import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateBudgetCategoryDto } from './dto/create-budget-category.dto';
import { UpdateBudgetCategoryDto } from './dto/update-budget-category.dto';
import { TransactionType } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

@Injectable()
export class BudgetCategoryService {
  constructor(private readonly prisma: PrismaService) {}

  // --- HÀM HELPER: KIỂM TRA TRẠNG THÁI NGÂN SÁCH ---
  public getBudgetStatus(usage: Decimal | number, amount: Decimal | number) {
    const usageNum = Number(usage);
    const amountNum = Number(amount);

    if (amountNum === 0) return { status: 'NORMAL', percentage: 0, message: 'Ngân sách chưa thiết lập giới hạn' };

    const percentage = (usageNum / amountNum) * 100;

    if (percentage >= 100) {
      return { status: 'EXCEEDED', percentage, message: 'Đã vượt quá ngân sách!' };
    } else if (percentage >= 90) {
      return { status: 'WARNING', percentage, message: 'Đã chi tiêu trên 90% ngân sách!' };
    } else {
      return { status: 'NORMAL', percentage, message: 'Ngân sách ổn định' };
    }
  }

  // --- HÀM TÍNH TOÁN LẠI USAGE (Dùng cho TransactionService) ---
  async recalculateBudgetUsage(
    userId: string, 
    categoryId: string | null, 
    defaultCategoryId: string | null, 
    transactionDate: Date
  ) {
    const budget = await this.prisma.categoryBudget.findFirst({
      where: {
        userId,
        ...(categoryId ? { categoryId } : { defaultCategoryId }),
        startDate: { lte: transactionDate },
        endDate: { gte: transactionDate },
      },
    });

    if (!budget) return null;

    const aggregation = await this.prisma.transaction.aggregate({
      _sum: { amount: true },
      where: {
        userId,
        type: TransactionType.EXPENSE,
        date: { gte: budget.startDate, lte: budget.endDate },
        ...(categoryId ? { categoryId } : { defaultCategoryId }),
      },
    });

    const newUsage = Number(aggregation._sum.amount || 0);

    const updatedBudget = await this.prisma.categoryBudget.update({
      where: { id: budget.id },
      data: { usage: newUsage },
    });
    
    const alertInfo = this.getBudgetStatus(newUsage, budget.amount);
    return { ...updatedBudget, ...alertInfo };
  }

  async createBudget(
    createBudgetCategoryDto: CreateBudgetCategoryDto,
    userId: string,
  ) {
    const { userCategoryId, defaultCategoryId, amount, startDate, endDate } =
      createBudgetCategoryDto;

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Không tìm thấy người dùng');

    if (userCategoryId && defaultCategoryId) {
      throw new BadRequestException('Không thể sử dụng cả userCategoryId và defaultCategoryId cùng lúc');
    }

    if (!userCategoryId && !defaultCategoryId) {
      throw new BadRequestException('Phải cung cấp userCategoryId hoặc defaultCategoryId');
    }

    if (amount <= 0) throw new BadRequestException('Số tiền phải lớn hơn 0');

    if (new Date(startDate) >= new Date(endDate)) {
      throw new BadRequestException('Ngày bắt đầu phải trước ngày kết thúc');
    }

    if (userCategoryId) {
      const category = await this.prisma.category.findFirst({
        where: { id: userCategoryId, userId: userId },
      });
      if (!category) throw new NotFoundException('Danh mục người dùng không tìm thấy');
    }

    if (defaultCategoryId) {
      const defaultCategory = await this.prisma.defaultCategory.findUnique({
        where: { id: defaultCategoryId },
      });
      if (!defaultCategory) throw new NotFoundException('Danh mục mặc định không tìm thấy');
    }

    const existingBudget = await this.prisma.categoryBudget.findFirst({
      where: {
        userId,
        ...(userCategoryId ? { categoryId: userCategoryId } : { defaultCategoryId: defaultCategoryId }),
        OR: [
          { AND: [{ startDate: { lte: startDate } }, { endDate: { gte: startDate } }] },
          { AND: [{ startDate: { lte: endDate } }, { endDate: { gte: endDate } }] },
          { AND: [{ startDate: { gte: startDate } }, { endDate: { lte: endDate } }] }
        ]
      },
    });

    if (existingBudget) {
      throw new BadRequestException('Ngân sách dành cho danh mục và khoảng thời gian này đã tồn tại');
    }

    const aggregation = await this.prisma.transaction.aggregate({
      _sum: { amount: true },
      where: {
        userId,
        type: TransactionType.EXPENSE,
        date: { gte: startDate, lte: endDate },
        ...(userCategoryId ? { categoryId: userCategoryId } : { defaultCategoryId: defaultCategoryId }),
      },
    });

    const initialUsage = Number(aggregation._sum.amount || 0);

    const budget = await this.prisma.categoryBudget.create({
      data: {
        userId: userId,
        categoryId: userCategoryId,
        defaultCategoryId: defaultCategoryId,
        startDate: startDate,
        endDate: endDate,
        amount: amount,
        usage: initialUsage,
      },
    });

    const alertInfo = this.getBudgetStatus(initialUsage, amount);

    return {
      message: 'Ngân sách được tạo thành công',
      data: { ...budget, ...alertInfo },
    };
  }

  // --- 2. LẤY DANH SÁCH NGÂN SÁCH (ĐÃ CẬP NHẬT: Self-healing) ---
  async getUserBudgets(userId: string) {
    const budgets = await this.prisma.categoryBudget.findMany({
      where: { userId },
      include: {
        category: true,
        defaultCategory: true,
      },
      orderBy: { createdAt: 'desc' }
    });

    // Tự động tính toán lại usage cho TOÀN BỘ danh sách để đảm bảo chính xác
    // Sử dụng Promise.all để chạy song song cho nhanh
    const updatedBudgets = await Promise.all(budgets.map(async (budget) => {
        // Tính tổng thực tế
        const aggregation = await this.prisma.transaction.aggregate({
            _sum: { amount: true },
            where: {
                userId: budget.userId,
                type: TransactionType.EXPENSE,
                date: { gte: budget.startDate, lte: budget.endDate },
                ...(budget.categoryId
                    ? { categoryId: budget.categoryId }
                    : { defaultCategoryId: budget.defaultCategoryId }),
            },
        });

        const realTimeUsage = Number(aggregation._sum.amount || 0);
        
        // Nếu usage trong DB khác thực tế, update lại DB
        if (Number(budget.usage) !== realTimeUsage) {
            await this.prisma.categoryBudget.update({
                where: { id: budget.id },
                data: { usage: realTimeUsage }
            });
            budget.usage = new Decimal(realTimeUsage); // Update object trong bộ nhớ để trả về đúng ngay lập tức
        }

        const alertInfo = this.getBudgetStatus(budget.usage, budget.amount);
        return {
            ...budget,
            ...alertInfo,
        };
    }));

    return {
      message: 'Ngân sách được lấy thành công',
      data: updatedBudgets,
    };
  }

  // --- 3. LẤY CHI TIẾT NGÂN SÁCH ---
  async getTransactionsForBudget(budgetId: string, userId: string) {
    const budget = await this.prisma.categoryBudget.findUnique({
      where: { id: budgetId },
      include: { category: true, defaultCategory: true }
    });

    if (!budget) throw new NotFoundException('Không tìm thấy ngân sách');
    if (budget.userId !== userId) throw new BadRequestException('Ngân sách không thuộc về người dùng này');
  
    // Self-healing cho chi tiết
    const aggregation = await this.prisma.transaction.aggregate({
        _sum: { amount: true },
        where: {
          userId: budget.userId,
          type: TransactionType.EXPENSE,
          date: { gte: budget.startDate, lte: budget.endDate },
          ...(budget.categoryId
            ? { categoryId: budget.categoryId }
            : { defaultCategoryId: budget.defaultCategoryId }),
        },
    });
    
    const realTimeUsage = Number(aggregation._sum.amount || 0);

    if (Number(budget.usage) !== realTimeUsage) {
        await this.prisma.categoryBudget.update({
            where: { id: budget.id },
            data: { usage: realTimeUsage }
        });
        budget.usage = new Decimal(realTimeUsage);
    }

    const where: any = {
      userId: userId,
      date: { gte: budget.startDate, lte: budget.endDate },
      type: TransactionType.EXPENSE, 
      ...(budget.categoryId 
          ? { categoryId: budget.categoryId, defaultCategoryId: null } 
          : { defaultCategoryId: budget.defaultCategoryId, categoryId: null })
    };
  
    const transactions = await this.prisma.transaction.findMany({
      where,
      include: { category: true, defaultCategory: true },
      orderBy: { date: 'desc' },
    });
  
    const alertInfo = this.getBudgetStatus(budget.usage, budget.amount);

    return {
      message: 'Giao dịch được lấy thành công',
      data: {
        budget: { ...budget, ...alertInfo },
        transactions: transactions,
      },
    };
  }

  async updateBudget(
    budgetId: string,
    updateBudgetCategoryDto: UpdateBudgetCategoryDto,
  ) {
    const budget = await this.prisma.categoryBudget.findUnique({
      where: { id: budgetId },
    });
    if (!budget) throw new NotFoundException('Không tìm thấy ngân sách');

    const newStartDate = updateBudgetCategoryDto.startDate
      ? new Date(updateBudgetCategoryDto.startDate)
      : budget.startDate;

    const newEndDate = updateBudgetCategoryDto.endDate
      ? new Date(updateBudgetCategoryDto.endDate)
      : budget.endDate;
    
    let targetUserCatId = budget.categoryId;
    let targetDefaultCatId = budget.defaultCategoryId;

    if (updateBudgetCategoryDto.userCategoryId !== undefined) {
        targetUserCatId = updateBudgetCategoryDto.userCategoryId;
        targetDefaultCatId = null;
    }
    if (updateBudgetCategoryDto.defaultCategoryId !== undefined) {
        targetDefaultCatId = updateBudgetCategoryDto.defaultCategoryId;
        targetUserCatId = null;
    }

    const aggregation = await this.prisma.transaction.aggregate({
      _sum: { amount: true },
      where: {
        userId: budget.userId,
        type: TransactionType.EXPENSE,
        date: { gte: newStartDate, lte: newEndDate },
        ...(targetUserCatId
          ? { categoryId: targetUserCatId }
          : { defaultCategoryId: targetDefaultCatId }),
      },
    });

    const newUsage = Number(aggregation._sum.amount || 0);

    const updatedBudget = await this.prisma.categoryBudget.update({
      where: { id: budget.id },
      data: {
        ...updateBudgetCategoryDto,
        categoryId: targetUserCatId,
        defaultCategoryId: targetDefaultCatId,
        usage: newUsage,
      },
    });

    const alertInfo = this.getBudgetStatus(
      newUsage, 
      updateBudgetCategoryDto.amount || budget.amount
    );

    return {
      message: 'Ngân sách được cập nhật thành công',
      data: { ...updatedBudget, ...alertInfo },
    };
  }

  async deleteBudget(budgetId: string) {
    const budget = await this.prisma.categoryBudget.findUnique({ where: { id: budgetId } });
    if (!budget) throw new NotFoundException('Không tìm thấy ngân sách');
    
    await this.prisma.categoryBudget.delete({ where: { id: budgetId } });
    
    return {
      message: 'Ngân sách được xóa thành công',
      data: budget,
    };
  }
}