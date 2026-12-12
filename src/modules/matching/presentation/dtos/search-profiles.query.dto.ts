import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class SearchProfilesQueryDto {
  @ApiProperty({ minLength: 2, maxLength: 40, example: 'Claire' })
  @IsString()
  @MaxLength(40)
  q!: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 20, default: 15 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number;
}
