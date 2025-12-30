import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { PrismaService } from 'src/prisma/prisma.service';
import { comparePasswordHelper, generateRandomCode, getExpirationTime, hashPasswordHelper } from 'src/utils/helpers';
import { AccountType, UserStatus } from '@prisma/client';
import { MailService } from 'src/mail/mail.service';
import { WalletService } from 'src/wallet/wallet.service';

@Injectable()
export class UserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
    private readonly walletService: WalletService
  ) {}

  async isEmailExist(email: string) {
    const user = await this.prisma.user.findUnique({
      where: {
        email: email
      }
    })
    return !!user;
  }

  async createUser(createUserDto: CreateUserDto) {
    const {fullName, email, password} = createUserDto;
    const hashedPassword = await hashPasswordHelper(password);

    const existingUser = await this.isEmailExist(email);
    if(existingUser){
      throw new BadRequestException('Email đã được sử dụng.');
    }

    const verificationCode = generateRandomCode();
    const expirationTime = getExpirationTime(10);

    try {
      // 2. Dùng Prisma Transaction (QUAN TRỌNG)
      const result = await this.prisma.$transaction(async (prismaTx) => {
        // Bước A: Tạo User
        const newUser = await prismaTx.user.create({
          data: {
            fullName,
            email,
            password: hashedPassword,
            accountType: AccountType.EMAIL,
            codeID: verificationCode,
            codeExpired: expirationTime,
            status: UserStatus.INACTIVE, // Mặc định chưa kích hoạt
          },
        });

        // Bước B: Tạo Wallet ngay lập tức gắn với User này
        await prismaTx.wallet.create({
          data: {
            userId: newUser.id,
            totalBalance: 0,
            totalIncome: 0,
            totalExpense: 0
          }
        });

        return newUser;
      });

      // 3. Gửi email (Gửi sau khi Transaction thành công)
      // Nếu gửi mail lỗi, User vẫn được tạo (chấp nhận được), user có thể xin gửi lại code sau.
      await this.mailService.sendVerificationEmail(fullName, verificationCode, email).catch(err => {
          console.error("Gửi mail lỗi:", err);
          // Không throw lỗi ở đây để tránh user tưởng đăng ký thất bại
      });

      return {
        message: 'Người dùng đã được tạo thành công. Vui lòng kiểm tra email để xác minh.',
        data: result,
      };

    } catch (error) {
      throw new InternalServerErrorException('Đăng ký không thành công: ' + error.message);
    }
  

  }

  async verifyEmail(codeID: string, email: string){
    // Validate inputs
    if (!email || !codeID) {
      throw new BadRequestException('Email và mã xác minh là bắt buộc');
    }

    const trimmedEmail = email.trim();
    const trimmedCode = codeID.trim();

    if (!trimmedEmail || !trimmedCode) {
      throw new BadRequestException('Email và mã xác minh không được để trống');
    }

    // Basic email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      throw new BadRequestException('Định dạng email không hợp lệ');
    }

    // Find user by email AND codeID - đảm bảo codeID thuộc về email này
    const user = await this.prisma.user.findFirst({
      where: {
        email: trimmedEmail,
        codeID: trimmedCode,
        codeExpired: {
          gt: new Date() 
        },
        status: UserStatus.INACTIVE // Chỉ verify user chưa active
      }
    });

    console.log('Verifying email:', trimmedEmail, 'with code:', trimmedCode);
    console.log('Found user:', user);

    if(!user){
      throw new BadRequestException('Mã xác minh không hợp lệ hoặc đã hết hạn');
    }

    // Update user status to active
    const updatedUser = await this.prisma.user.update({
      where:{id: user.id},
      data:{
        status: UserStatus.ACTIVE,
        codeID: null,
        codeExpired: null
      }
    })

    return {
      message: 'Email đã được xác minh thành công',
      data: updatedUser
    }
  }

  async changePassword(userEmail: string, newPassword: string, oldPassword: string) {
    const user = await this.prisma.user.findUnique({
      where:{email: userEmail}
    })
    if(!user){
      throw new BadRequestException('Nguời dùng không tồn tại');
    }
  
    const isPasswordValid = await comparePasswordHelper(oldPassword, user?.password || '');
    if(!isPasswordValid){
      throw new BadRequestException('Mật khẩu cũ không đúng');
    }
    console.log(isPasswordValid);
  
    const hashedPassword = await hashPasswordHelper(newPassword);
    const updatedUser = await this.prisma.user.update({
      where:{id: user.id},
      data:{password: hashedPassword}
    })
    return {
      message: 'Đổi mật khẩu thành công',
      data: updatedUser
    }
  }

  async requestPasswordReset(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new BadRequestException('Người dùng không tồn tại');
  
    const code = generateRandomCode();
    const expires = getExpirationTime(10); // 10 phút
    await this.prisma.user.update({
      where: { id: user.id },
      data: { codeID: code, codeExpired: expires },
    });
  
    await this.mailService.sendVerificationEmail(user.fullName ?? '', code, email);
    return { message: 'Mã đặt lại đã gửi đến email' };
  }
  
  async resetPassword(email: string, code: string, newPassword: string) {
    const user = await this.prisma.user.findFirst({
      where: { email, codeID: code, codeExpired: { gt: new Date() } },
    });
    if (!user) throw new BadRequestException('Mã đặt lại không hợp lệ hoặc đã hết hạn');
  
    const hashed = await hashPasswordHelper(newPassword);
    const updatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: { password: hashed, codeID: null, codeExpired: null },
    });
  
    return { message: 'Đặt lại mật khẩu thành công', data: { id: updatedUser.id, email: updatedUser.email } };
  }

}
