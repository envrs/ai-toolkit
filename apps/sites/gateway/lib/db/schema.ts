import {
  boolean,
  doublePrecision,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  bigint,
} from 'drizzle-orm/pg-core';

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('emailVerified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
});

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expiresAt').notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('createdAt').notNull().defaultNow(),
    updatedAt: timestamp('updatedAt').notNull().defaultNow(),
    ipAddress: text('ipAddress'),
    userAgent: text('userAgent'),
    userId: text('userId')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  table => [index('session_userId_idx').on(table.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('accountId').notNull(),
    providerId: text('providerId').notNull(),
    userId: text('userId')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('accessToken'),
    refreshToken: text('refreshToken'),
    idToken: text('idToken'),
    accessTokenExpiresAt: timestamp('accessTokenExpiresAt'),
    refreshTokenExpiresAt: timestamp('refreshTokenExpiresAt'),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('createdAt').notNull().defaultNow(),
    updatedAt: timestamp('updatedAt').notNull().defaultNow(),
  },
  table => [
    index('account_userId_idx').on(table.userId),
    index('account_provider_account_idx').on(table.providerId, table.accountId),
  ],
);

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expiresAt').notNull(),
  createdAt: timestamp('createdAt').defaultNow(),
  updatedAt: timestamp('updatedAt').defaultNow(),
});

export const gatewayApiKeys = pgTable(
  'gateway_api_keys',
  {
    id: text('id').primaryKey(),
    ownerId: text('ownerId').notNull(),
    keyHash: text('keyHash').notNull(),
    salt: text('salt').notNull(),
    tenantId: text('tenantId').notNull(),
    label: text('label').notNull(),
    scopes: jsonb('scopes')
      .$type<string[]>()
      .notNull()
      .default(['gateway:chat']),
    budgetCap: doublePrecision('budgetCap'),
    expiresAt: bigint('expiresAt', { mode: 'number' }),
    createdAt: bigint('createdAt', { mode: 'number' }).notNull(),
    revoked: boolean('revoked').notNull().default(false),
  },
  table => [
    index('gateway_api_keys_owner_created_idx').on(
      table.ownerId,
      table.createdAt,
    ),
  ],
);
