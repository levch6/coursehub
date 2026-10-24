import type { ValidationError } from '@nestjs/common';

/**
 * class-validator's own messages are English ("page must be an integer number");
 * the UI shows API messages as they are, so they are said in Ukrainian here.
 * Messages written for a field (already Ukrainian) are kept.
 */
const BY_CONSTRAINT: Record<string, (field: string) => string> = {
  whitelistValidation: (f) => `Невідоме поле «${f}»`,
  isDefined: (f) => `Поле «${f}» обовʼязкове`,
  isNotEmpty: (f) => `Поле «${f}» не може бути порожнім`,
  isString: (f) => `Поле «${f}» має бути рядком`,
  isBoolean: (f) => `Поле «${f}» має бути true або false`,
  isInt: (f) => `Поле «${f}» має бути цілим числом`,
  isNumber: (f) => `Поле «${f}» має бути числом`,
  min: (f) => `Значення поля «${f}» замале`,
  max: (f) => `Значення поля «${f}» завелике`,
  minLength: (f) => `Поле «${f}» закоротке`,
  maxLength: (f) => `Поле «${f}» задовге`,
  isArray: (f) => `Поле «${f}» має бути списком`,
  arrayMinSize: (f) => `У списку «${f}» замало значень`,
  arrayMaxSize: (f) => `У списку «${f}» забагато значень`,
  isIn: (f) => `Недопустиме значення поля «${f}»`,
  isEnum: (f) => `Недопустиме значення поля «${f}»`,
  isEmail: () => 'Вкажіть коректний email',
  isUrl: (f) => `Поле «${f}» має бути адресою`,
};
const FALLBACK = (field: string) => `Некоректне значення поля «${field}»`;
const UKRAINIAN = /[А-ЩЬЮЯҐЄІЇа-щьюяґєії]/;

/** Flat list of messages for a 400, nested fields as `parent.child`. */
export function validationMessages(
  errors: ValidationError[],
  parent = '',
): string[] {
  return errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const own = Object.entries(error.constraints ?? {}).map(
      ([constraint, message]) =>
        UKRAINIAN.test(message)
          ? message
          : (BY_CONSTRAINT[constraint] ?? FALLBACK)(field),
    );
    return [...own, ...validationMessages(error.children ?? [], field)];
  });
}
