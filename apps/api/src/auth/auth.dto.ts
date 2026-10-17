import {
  NOTIFICATION_FREQUENCIES,
  type NotificationFrequency,
} from '@coursehub/contracts';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/** bcrypt uses only the first 72 bytes, hence the upper bound. */
function Password(): PropertyDecorator {
  return (target, key) => {
    IsString()(target, key);
    MinLength(8, { message: 'Пароль має містити щонайменше 8 символів' })(
      target,
      key,
    );
    MaxLength(72, { message: 'Пароль занадто довгий' })(target, key);
    Matches(/(?=.*\p{L})(?=.*\d)/u, {
      message: 'Пароль має містити літери й цифри',
    })(target, key);
  };
}

export class RegisterDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Вкажіть коректний email' })
  @MaxLength(254)
  email: string;

  @Password()
  password: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  fullName?: string;

  @IsOptional()
  @IsBoolean()
  remember?: boolean;
}

export class LoginDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Вкажіть коректний email' })
  email: string;

  @IsString()
  @MaxLength(72)
  password: string;

  @IsOptional()
  @IsBoolean()
  remember?: boolean;
}

export class ForgotPasswordDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Вкажіть коректний email' })
  email: string;
}

export class ResetPasswordDto {
  @IsString()
  @MaxLength(100)
  token: string;

  @Password()
  password: string;
}

export class ChangePasswordDto {
  @IsString()
  @MaxLength(72)
  currentPassword: string;

  @Password()
  newPassword: string;
}

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  fullName?: string;

  @IsOptional()
  @IsIn(NOTIFICATION_FREQUENCIES)
  notifFrequency?: NotificationFrequency;
}
