import { plainToInstance } from 'class-transformer';
import { IsInt, IsString, Max, validate } from 'class-validator';
import { validationMessages } from './validation-messages.js';

class Query {
  @IsInt()
  @Max(10)
  page!: number;

  @IsString({ message: 'Вкажіть назву' })
  title!: string;
}

describe('validationMessages', () => {
  it('says class-validator messages in Ukrainian and keeps our own', async () => {
    const errors = await validate(
      plainToInstance(Query, { page: 11.5, title: 3, role: 'admin' }),
      { whitelist: true, forbidNonWhitelisted: true },
    );
    expect(validationMessages(errors).sort()).toEqual(
      [
        'Вкажіть назву',
        'Невідоме поле «role»',
        'Значення поля «page» завелике',
        'Поле «page» має бути цілим числом',
      ].sort(),
    );
  });

  it('names nested fields by their path', () => {
    expect(
      validationMessages([
        {
          property: 'price',
          children: [{ property: 'amount', constraints: { isNumber: 'x' } }],
        },
      ]),
    ).toEqual(['Поле «price.amount» має бути числом']);
  });
});
