export const up = (pgm) => {
  pgm.createTable('cards', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    quiz_id: {
      type: 'uuid',
      notNull: true,
      references: 'quizzes',
      onDelete: 'CASCADE',
    },
    question: {
      type: 'text',
      notNull: true,
    },
    answer: {
      type: 'text',
      notNull: true,
    },
    position: {
      type: 'integer',
      notNull: true,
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

  pgm.createIndex('cards', ['quiz_id', 'position'], {
    name: 'cards_quiz_position_idx',
  });
};

export const down = (pgm) => {
  pgm.dropTable('cards');
};