// Shared building blocks for feature modules.
export { IS_PUBLIC_KEY, Public } from './decorators/public.decorator.js';
export {
  AppException,
  type AppExceptionOptions,
} from './errors/app.exception.js';
export { ValidationProblemException } from './errors/validation-problem.exception.js';
export type { FieldError, ProblemDetails } from './errors/problem-details.js';
export { Money, DEFAULT_CURRENCY } from './money/money.js';
export {
  CurrencyMismatchError,
  InvalidMoneyError,
  MoneyOverflowError,
} from './money/money.errors.js';
export { MoneyColumn, moneyAmountTransformer } from './money/money-column.js';
export {
  PaginationQueryDto,
  MAX_PAGE_SIZE,
  DEFAULT_PAGE_SIZE,
} from './pagination/pagination-query.dto.js';
export { PageMetaDto, type Page } from './pagination/page.dto.js';
export {
  buildPage,
  parseSort,
  toSkipTake,
  type PageRequest,
  type SortOrder,
} from './pagination/pagination.js';
export { ApiProblemResponses } from './swagger/api-problem-responses.decorator.js';
