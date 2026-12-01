import { IS_PUBLIC_KEY } from '../common/decorators/public.decorator.js';
import { CategoriesController } from './categories/categories.controller.js';
import { ListingsController } from './listings/listings.controller.js';
import { LocationsController } from './listings/locations.controller.js';
import { ProviderListingsController } from './listings/provider-listings.controller.js';
import { ProvidersController } from './providers/providers.controller.js';

/**
 * Constitution IV: every endpoint declares its access. The catalog is public by design; the
 * deny-by-default auth guard (feature 003) relies on this metadata to keep it reachable.
 */
describe('catalog access declarations', () => {
  it.each([
    CategoriesController,
    ListingsController,
    LocationsController,
    ProvidersController,
    ProviderListingsController,
  ])('%o is declared @Public()', (controller) => {
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, controller)).toBe(true);
  });
});
