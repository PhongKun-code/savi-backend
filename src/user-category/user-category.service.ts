import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateUserCategoryDto } from './dto/create-user-category.dto';
import { UpdateUserCategoryDto } from './dto/update-user-category.dto';
import { TransactionType } from '@prisma/client';

@Injectable()
export class UserCategoryService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, createUserCategoryDto: CreateUserCategoryDto) {
    const { name, type, isDefault = false } = createUserCategoryDto;

    // Kiểm tra xem category đã tồn tại chưa
    const existingCategory = await this.prisma.category.findFirst({
      where: {
        userId,
        name,
        type,
      },
    });

    if (existingCategory) {
      throw new BadRequestException('Danh mục đã tồn tại');
    }

    const category = await this.prisma.category.create({
      data: {
        name,
        type,
        isDefault,
        userId,
      },
    });

    return {
      message: 'Danh mục được tạo thành công',
      data: category,
    };
  }

  async findAll(userId: string, type?: TransactionType) {
    const where: any = { userId };
    if (type) {
      where.type = type;
    }

    const categories = await this.prisma.category.findMany({
      where,
      orderBy: { name: 'asc' },
    });

    return {
      message: 'Danh mục được lấy thành công',
      data: categories,
    };
  }

  async findOne(userId: string, id: string) {
    const category = await this.prisma.category.findFirst({
      where: {
        id,
        userId,
      },
    });

    if (!category) {
      throw new NotFoundException('Không tìm thấy danh mục');
    }

    return {
      message: 'Danh mục được lấy thành công',
      data: category,
    };
  }

  async update(userId: string, id: string, updateUserCategoryDto: UpdateUserCategoryDto) {
    const category = await this.prisma.category.findFirst({
      where: {
        id,
        userId,
      },
    });

    if (!category) {
      throw new NotFoundException('Không tìm thấy danh mục');
    }

    // Kiểm tra xem tên mới có trùng với category khác không
    if (updateUserCategoryDto.name) {
      const existingCategory = await this.prisma.category.findFirst({
        where: {
          userId,
          name: updateUserCategoryDto.name,
          type: updateUserCategoryDto.type || category.type,
          NOT: { id },
        },
      });

      if (existingCategory) {
        throw new BadRequestException('Tên danh mục đã được sử dụng');
      }
    }

    const updatedCategory = await this.prisma.category.update({
      where: { id },
      data: updateUserCategoryDto,
    });

    return {
      message: 'Danh mục được cập nhật thành công',
      data: updatedCategory,
    };
  }

  async remove(userId: string, id: string) {
    const category = await this.prisma.category.findFirst({
      where: {
        id,
        userId,
      },
    });

    if (!category) {
      throw new NotFoundException('Không tìm thấy danh mục');
    }

    // Kiểm tra xem category có đang được sử dụng trong transactions không
    const transactionCount = await this.prisma.transaction.count({
      where: {
        categoryId: id,
      },
    });

    if (transactionCount > 0) {
      throw new BadRequestException('Không thể xóa danh mục đang được sử dụng trong giao dịch');
    }

    await this.prisma.category.delete({
      where: { id },
    });

    return {
      message: 'Danh mục được xóa thành công',
    };
  }
}
