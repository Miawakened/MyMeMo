export const up = (pgm) => {
  pgm.createTable("email_recipient_cooldowns", {
    recipient_key: {
      type: "char(64)",
      primaryKey: true,
    },
    reservation_id: {
      type: "uuid",
      unique: true,
    },
    reserved_until: {
      type: "timestamptz",
      notNull: true,
    },
    last_sent_at: {
      type: "timestamptz",
    },
  });

  pgm.createIndex("email_recipient_cooldowns", "last_sent_at", {
    name: "email_recipient_cooldowns_last_sent_at_idx",
  });
};

export const down = (pgm) => {
  pgm.dropTable("email_recipient_cooldowns");
};
