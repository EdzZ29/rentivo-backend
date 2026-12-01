import { Column, Entity, OneToMany } from 'typeorm';
import { AppBaseEntity } from '../../../database/base.entity.js';
import { UserRole } from './user-role.entity.js';

export enum UserStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
}

/**
 * A Rentivo account. The email is stored lower-cased and is unique. The password hash is never
 * selected by default (`select: false`), so it cannot leak into a response or a log.
 */
@Entity('users')
export class User extends AppBaseEntity {
  @Column({ type: 'varchar', length: 254, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 255, select: false })
  passwordHash: string;

  @Column({ type: 'varchar', length: 100 })
  fullName: string;

  @Column({
    type: 'enum',
    enum: UserStatus,
    enumName: 'user_status',
    default: UserStatus.ACTIVE,
  })
  status: UserStatus;

  @OneToMany(() => UserRole, (role) => role.user, { cascade: ['insert'] })
  roles: UserRole[];
}
