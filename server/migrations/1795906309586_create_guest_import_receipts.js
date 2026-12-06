
export const up = (pgm) => {
  pgm.createTable("guest_import_receipts", {
    user_id: {
      type: "uuid",
      notNull: true,
      references: "users",
      onDelete: "CASCADE",
    },
    import_id: {
      type: "uuid",
      notNull: true,
    },
    payload_hash: {
      type: "char(64)",
      notNull: true,
    },
    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
  });

  pgm.addConstraint("guest_import_receipts", "guest_import_receipts_pkey", {
    primaryKey: ["user_id", "import_id"],
  });
};

export const down = (pgm) => {
  pgm.dropTable("guest_import_receipts");
};