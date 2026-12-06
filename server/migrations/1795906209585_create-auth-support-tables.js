export const up = (pgm) => {
  pgm.createTable('sessions', {
    token_hash: {
      type: 'char(64)',
      primaryKey: true,
    },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users',
      onDelete: 'CASCADE',
    },
    expires_at: {
      type: 'timestamptz',
      notNull: true,
    },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('now()'),
    },
    last_used_at: {
      type: 'timestamptz',
    },
  });

  pgm.createIndex('sessions', 'user_id', {
    name: 'sessions_user_id_idx',
  });
  pgm.createIndex('sessions', 'expires_at', {
    name: 'sessions_expires_at_idx',
  });

  pgm.createTable('verification_tokens', {
    token_hash: {
      type: 'char(64)',
      primaryKey: true,
    },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users',
      onDelete: 'CASCADE',
    },
    expires_at: {
      type: 'timestamptz',
      notNull: true,
    },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('now()'),
    },
  });

  pgm.createIndex('verification_tokens', 'user_id', {
    name: 'verification_tokens_user_id_idx',
  });
  pgm.createIndex('verification_tokens', 'expires_at', {
    name: 'verification_tokens_expires_at_idx',
  });

  pgm.createTable('password_reset_tokens', {
    token_hash: {
      type: 'char(64)',
      primaryKey: true,
    },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users',
      onDelete: 'CASCADE',
    },
    expires_at: {
      type: 'timestamptz',
      notNull: true,
    },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('now()'),
    },
  });

  pgm.createIndex('password_reset_tokens', 'user_id', {
    name: 'password_reset_tokens_user_id_idx',
  });
  pgm.createIndex('password_reset_tokens', 'expires_at', {
    name: 'password_reset_tokens_expires_at_idx',
  });
};

export const down = (pgm) => {
  pgm.dropTable('password_reset_tokens');
  pgm.dropTable('verification_tokens');
  pgm.dropTable('sessions');
};