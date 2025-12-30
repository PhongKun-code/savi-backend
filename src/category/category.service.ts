import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { TransactionType } from '@prisma/client';

@Injectable()
export class CategoryService {
  constructor(private readonly prisma: PrismaService) {}

  async getDefaultCategories(type?: 'INCOME' | 'EXPENSE') {
    const where: any = {};
    if (type) {
      if (type !== 'INCOME' && type !== 'EXPENSE') {
        throw new BadRequestException('Danh mục không hợp lệ');
      }
      where.type = type as TransactionType;
    }

    const categories = await this.prisma.defaultCategory.findMany({
      where,
      orderBy: { name: 'asc' }
    });

    return {
      message: 'Danh mục mặc định được lấy thành công',
      data: categories
    };
  }
}
