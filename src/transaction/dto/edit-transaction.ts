import { TransactionType } from "@prisma/client";
import { Transform } from "class-transformer";
import { IsEnum, IsNumber, IsOptional, IsString } from "class-validator";

export class editTransactionDto {
    
    @IsOptional()
    @IsEnum(TransactionType)
    type: TransactionType;

    @IsOptional()
    @IsNumber()
    @Transform(({ value }) => parseFloat(value))
    amount: number;

    @IsOptional()
    note?: string;

    @IsOptional()
    date?: Date;

   
    @IsOptional()
    @IsString()
    userCategoryId?: string; 
    
    @IsOptional()
    @IsString()
    defaultCategoryId?: string; 
    @IsOptional()
  @IsString()
  imageData?: string; // Chuỗi Base64 của ảnh mới (nếu có)

  @IsOptional()
  @IsString()
  imageUrl?: string; // URL ảnh mới (nếu có)
}