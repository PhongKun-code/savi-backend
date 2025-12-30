import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { UpdateWalletDto } from './dto/update-wallet.dto';

@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  async createWallet(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: {id: userId},
    });
    if(!user){
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    const wallet = await this.prisma.wallet.create({
      data:{
        userId: userId,
      }
    });
    return {
      message: 'Ví được tạo thành công',
      data: wallet,
    }
  }

  async getWallet(userId: string) {
    const wallet = await this.prisma.wallet.findUnique({
      where: {userId: userId},
    });
    if(!wallet){
      throw new NotFoundException('Không tìm thấy ví');
    }
    return {
      message: 'Ví được lấy thành công',
      data: wallet,
    }
  }

  async updateWallet(userId: string, updateWalletDto: UpdateWalletDto) {
    const wallet = await this.getWallet(userId);
    if(!wallet){
      throw new NotFoundException('Không tìm thấy ví');
    }
    const updateWallet = await this.prisma.wallet.update({
      where: {userId: userId},
      data:{
        totalExpense: updateWalletDto.totalExpense,
        totalIncome: updateWalletDto.totalIncome,
        totalBalance: updateWalletDto.totalBalance,
      }
    })
    return {
      message: 'Ví được cập nhật thành công',
      data: updateWallet,
    }
  }
}
