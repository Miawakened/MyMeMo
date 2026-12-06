export const up = (pgm) => {
  pgm.createTable("email_change_tokens", {
    user_id: {
      type: "uuid",
      primaryKey: true,
      references: "users",
      onDelete: "CASCADE",
    },
    new_email: {
      type: "varchar(254)",
      notNull: true,
    },
    new_email_normalized: {
      type: "varchar(254)",
      notNull: true,
    },
    token_hash: {
      type: "char(64)",
      notNull: true,
      unique: true,
    },
    expires_at: {
      type: "timestamptz",
      notNull: true,
    },
    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
  });

  pgm.createIndex("email_change_tokens", "new_email_normalized", {
    unique: true,
    name: "email_change_tokens_new_email_normalized_unique",
  });

  pgm.createIndex("email_change_tokens", "expires_at", {
    name: "email_change_tokens_expires_at_idx",
  });
};

export const down = (pgm) => {
  pgm.dropTable("email_change_tokens");
};