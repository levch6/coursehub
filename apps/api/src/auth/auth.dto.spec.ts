import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RegisterDto } from './auth.dto.js';

const check = async (body: object) => {
  const dto = plainToInstance(RegisterDto, body);
  const errors = await validate(dto);
  return {
    dto,
    messages: errors.flatMap((e) => Object.values(e.constraints ?? {})),
  };
};

describe('RegisterDto', () => {
  it('normalizes the email', async () => {
    const { dto, messages } = await check({
      email: '  Olena@Example.COM ',
      password: 'abcdefg1',
    });
    expect(messages).toEqual([]);
    expect(dto.email).toBe('olena@example.com');
  });

  it('limits the password to the 72 bytes bcrypt uses, not to 72 characters', async () => {
    const fits = 'п'.repeat(35) + '1'; // 71 bytes
    const tooLong = 'п'.repeat(36) + '1'; // 73 bytes, 37 characters
    expect((await check({ email: 'a@b.ua', password: fits })).messages).toEqual(
      [],
    );
    expect(
      (await check({ email: 'a@b.ua', password: tooLong })).messages,
    ).toEqual([
      'Пароль занадто довгий: до 72 латинських або 36 кириличних символів',
    ]);
  });

  it('checks a password of any length in linear time', async () => {
    // class-validator runs every rule even after the length check fails, and the
    // body limit lets 100 KB through: a backtracking pattern took seconds here
    const started = performance.now();
    const { messages } = await check({
      email: 'a@b.ua',
      password: '1'.repeat(100_000),
    });
    expect(performance.now() - started).toBeLessThan(200);
    expect(messages).toContain('Пароль має містити літери й цифри');
    expect(
      (await check({ email: 'a@b.ua', password: 'пароль12' })).messages,
    ).toEqual([]);
    expect(
      (await check({ email: 'a@b.ua', password: 'abcdefgh' })).messages,
    ).toEqual(['Пароль має містити літери й цифри']);
  });

  it('answers in Ukrainian', async () => {
    const { messages } = await check({ email: 'nope', password: 'short' });
    expect(messages).toEqual(
      expect.arrayContaining([
        'Вкажіть коректний email',
        'Пароль має містити щонайменше 8 символів',
        'Пароль має містити літери й цифри',
      ]),
    );
  });
});
