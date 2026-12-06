export const up = (pgm) => {
  pgm.createTable('quizzes', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users',
      onDelete: 'CASCADE',
    },
    topic_id: {
      type: 'uuid',
      notNull: true,
      references: 'topics',
      onDelete: 'CASCADE',
    },
    name: {
      type: 'text',
      notNull: true,
    },
    icon: {
      type: 'text',
    },
    image_key: {
      type: 'text',
    },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('now()'),
    },
    updated_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('now()'),
    },
  });

  pgm.createIndex('quizzes', 'user_id', {
    name: 'quizzes_user_id_idx',
  });

  pgm.createIndex('quizzes', 'topic_id', {
    name: 'quizzes_topic_id_idx',
  });
};

export const down = (pgm) => {
  pgm.dropTable('quizzes');
};