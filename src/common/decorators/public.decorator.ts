import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'rentivo:isPublic';

/**
 * Declares that a route or controller needs no authentication (constitution IV: every endpoint
 * declares its access). The deny-by-default authentication guard added in feature 002 reads
 * IS_PUBLIC_KEY and lets these routes through; everything else will require a valid token.
 */
export const Public = (): MethodDecorator & ClassDecorator =>
  SetMetadata(IS_PUBLIC_KEY, true);
