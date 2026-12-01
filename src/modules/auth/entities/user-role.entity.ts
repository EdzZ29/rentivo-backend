import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { AppBaseEntity } from '../../../database/base.entity.js';
import type { User } from './user.entity.js';

/** Platform roles (shared/contracts/api-conventions.md §5). An account may hold several. */
export enum PlatformRole {
  CUSTOMER = 'CUSTOMER',
  PROVIDER = 'PROVIDER',
  AFFILIATE = 'AFFILIATE',
  ADMIN = 'ADMIN',
}

/** One platform role granted to a user. */
@Entity('user_roles')
@Unique('user_roles_user_role_uq', ['userId', 'role'])
export class UserRole extends AppBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne('User', (user: User) => user.roles, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'enum', enum: PlatformRole, enumName: 'platform_role' })
  role: PlatformRole;
}
