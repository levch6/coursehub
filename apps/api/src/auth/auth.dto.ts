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
  MaxLength,
  MinLength,
  ValidateBy,
} from 'class-validator';
import { LOCALES, type Locale } from '../i18n/letters.js';

const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/**
 * bcrypt uses only the first 72 bytes and silently drops the rest; a Cyrillic
 * letter takes two bytes in UTF-8, so the limit is in bytes, not characters.
 */
const PASSWORD_MAX_BYTES = 72;

function MaxPasswordBytes(): PropertyDecorator {
  return ValidateBy({
    name: 'maxPasswordBytes',
    validator: {
      validate: (value) =>
        typeof value === 'string' &&
        Buffer.byteLength(value, 'utf8') <= PASSWORD_MAX_BYTES,
      defaultMessage: () =>
        'Пароль занадто довгий: до 72 латинських або 36 кириличних символів',
    },
  });
}

/**
 * Two single-character searches, linear in the length. Not one pattern with
 * lookaheads (`(?=.*\p{L})(?=.*\d)`): it backtracks quadratically, and every
 * rule runs even after the length check fails, so a 100 KB password from the
 * sign-up form held the API for seven seconds.
 */
function HasLettersAndDigits(): PropertyDecorator {
  return ValidateBy({
    name: 'hasLettersAndDigits',
    validator: {
      validate: (value) =>
        typeof value === 'string' && /\p{L}/u.test(value) && /\d/.test(value),
      defaultMessage: () => 'Пароль має містити літери й цифри',
    },
  });
}

function Password(): PropertyDecorator {
  return (target, key) => {
    IsString({ message: 'Вкажіть пароль' })(target, key);
    MinLength(8, { message: 'Пароль має містити щонайменше 8 символів' })(
      target,
      key,
    );
    MaxPasswordBytes()(target, key);
    HasLettersAndDigits()(target, key);
  };
}

const EMAIL_TOO_LONG = { message: 'Email занадто довгий' };
const NAME_TOO_LONG = { message: 'Імʼя занадто довге' };

export class RegisterDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Вкажіть коректний email' })
  @MaxLength(254, EMAIL_TOO_LONG)
  email: string;

  @Password()
  password: string;

  @IsOptional()
  @IsString()
  @MaxLength(100, NAME_TOO_LONG)
  fullName?: string;

  @IsOptional()
  @IsBoolean()
  remember?: boolean;
}

export class LoginDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Вкажіть коректний email' })
  email: string;

  @IsString({ message: 'Вкажіть пароль' })
  @MaxPasswordBytes()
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
  @MaxLength(100, { message: 'Посилання для відновлення недійсне' })
  token: string;

  @Password()
  password: string;
}

export class ChangePasswordDto {
  @IsString({ message: 'Вкажіть поточний пароль' })
  @MaxPasswordBytes()
  currentPassword: string;

  @Password()
  newPassword: string;
}

/** Deleting the account asks for the password again: a session left open is not enough. */
export class DeleteAccountDto {
  @IsString({ message: 'Вкажіть пароль' })
  @MaxPasswordBytes()
  password: string;
}

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(100, NAME_TOO_LONG)
  fullName?: string;

  @IsOptional()
  @IsIn(NOTIFICATION_FREQUENCIES)
  notifFrequency?: NotificationFrequency;

  @IsOptional()
  @IsIn(LOCALES)
  locale?: Locale;
}
