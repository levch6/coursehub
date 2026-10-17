import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreatePlatformDto, UpdatePlatformDto } from './admin.dto.js';

const failedFields = async (cls: new () => object, body: object) =>
  (await validate(plainToInstance(cls, body))).map((e) => e.property).sort();

describe('platform DTOs', () => {
  it('requires name, address and type when creating', async () => {
    expect(await failedFields(CreatePlatformDto, { code: 'new-src' })).toEqual([
      'baseUrl',
      'name',
      'parseType',
    ]);
  });

  it('accepts a complete new platform', async () => {
    expect(
      await failedFields(CreatePlatformDto, {
        code: 'new-src',
        name: 'New Source',
        baseUrl: 'https://example.org',
        parseType: 'api',
        maxCourses: 500,
      }),
    ).toEqual([]);
  });

  it('lets an update change one field', async () => {
    expect(await failedFields(UpdatePlatformDto, { isActive: false })).toEqual(
      [],
    );
    expect(await failedFields(UpdatePlatformDto, { maxCourses: 0 })).toEqual([
      'maxCourses',
    ]);
  });
});
