import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ValidationProblemException } from '../errors/validation-problem.exception.js';
import { PaginationQueryDto } from './pagination-query.dto.js';
import { buildPage, parseSort, toSkipTake } from './pagination.js';

const parse = (query: Record<string, string>) => {
  const dto = plainToInstance(PaginationQueryDto, query);
  return {
    dto,
    errors: validateSync(dto, { whitelist: true, forbidNonWhitelisted: true }),
  };
};

describe('PaginationQueryDto', () => {
  it('defaults to page 1, size 20', () => {
    const { dto, errors } = parse({});
    expect(errors).toEqual([]);
    expect(dto).toMatchObject({ page: 1, pageSize: 20 });
    expect(dto.sort).toBeUndefined();
  });

  it('converts query strings to numbers', () => {
    const { dto, errors } = parse({
      page: '3',
      pageSize: '50',
      sort: '-createdAt',
    });
    expect(errors).toEqual([]);
    expect(dto).toMatchObject({ page: 3, pageSize: 50, sort: '-createdAt' });
  });

  it.each([
    [{ page: '0' }, 'page'],
    [{ page: '-1' }, 'page'],
    [{ page: 'abc' }, 'page'],
    [{ page: '1.5' }, 'page'],
    [{ pageSize: '0' }, 'pageSize'],
    [{ pageSize: '101' }, 'pageSize'],
    [{ pageSize: 'ten' }, 'pageSize'],
    [{ sort: 'created_at; DROP TABLE' }, 'sort'],
    [{ sort: '--createdAt' }, 'sort'],
    [{ sort: '' }, 'sort'],
  ])('rejects %o', (query, field) => {
    const { errors } = parse(query);
    expect(errors.map((e) => e.property)).toContain(field);
  });
});

describe('toSkipTake', () => {
  it('computes the offset', () => {
    expect(toSkipTake({ page: 3, pageSize: 20 })).toEqual({
      skip: 40,
      take: 20,
    });
  });
});

describe('buildPage', () => {
  it('computes totalPages', () => {
    expect(buildPage(['a', 'b'], 41, { page: 1, pageSize: 20 }).meta).toEqual({
      page: 1,
      pageSize: 20,
      totalItems: 41,
      totalPages: 3,
    });
  });

  it('reports zero pages when empty', () => {
    expect(buildPage([], 0, { page: 1, pageSize: 20 })).toEqual({
      data: [],
      meta: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
    });
  });

  it('returns empty data past the last page without failing', () => {
    expect(buildPage([], 5, { page: 9, pageSize: 20 }).meta).toMatchObject({
      page: 9,
      totalPages: 1,
    });
  });
});

describe('parseSort', () => {
  const allowed = ['createdAt', 'pricePerDay'] as const;

  it('returns the fallback when no sort is given', () => {
    expect(parseSort(undefined, allowed, { createdAt: 'DESC' })).toEqual({
      createdAt: 'DESC',
    });
  });

  it('maps a leading minus to descending', () => {
    expect(parseSort('-pricePerDay', allowed)).toEqual({ pricePerDay: 'DESC' });
    expect(parseSort('createdAt', allowed)).toEqual({ createdAt: 'ASC' });
  });

  it('rejects fields that are not allowed with a 422 on sort', () => {
    try {
      parseSort('passwordHash', allowed);
      throw new Error('expected parseSort to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationProblemException);
      expect((error as ValidationProblemException).errors).toEqual([
        expect.objectContaining({ field: 'sort', code: 'INVALID_VALUE' }),
      ]);
    }
  });
});
