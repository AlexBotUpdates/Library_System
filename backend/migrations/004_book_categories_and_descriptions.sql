BEGIN;

INSERT INTO category (name, description) VALUES
  ('Fiction', 'Imaginative narrative prose across literary and popular genres.'),
  ('Historical Fiction', 'Narratives set in distinct historical periods and cultural contexts.'),
  ('Contemporary Fiction', 'Modern literary fiction exploring present-day themes and society.'),
  ('Classic Literature', 'Enduring works of literary significance across generations.'),
  ('Short Stories', 'Curated collections of brief, self-contained narrative fiction.'),
  ('Magical Realism', 'Realistic settings interwoven with surreal or magical elements.'),
  ('Indian Literature', 'Works by Indian authors exploring regional and national narratives.'),
  ('Coming of Age', 'Stories centered on youth, personal growth, and identity.'),
  ('Dystopian', 'Speculative fiction examining authoritarian or fractured societies.'),
  ('Science Fiction', 'Speculative works grounded in future science, space, and technology.'),
  ('Mystery & Crime', 'Detective stories, investigations, and suspenseful thrillers.'),
  ('Computer Science', 'Software engineering, distributed systems, and computing fundamentals.'),
  ('History', 'Non-fiction accounts of human civilizations and historical events.'),
  ('Psychology', 'Studies of cognition, behavior, and human decision-making.'),
  ('Science', 'Popular science, astronomy, and natural philosophy.')
ON CONFLICT (name) DO UPDATE
  SET description = COALESCE(NULLIF(category.description, ''), EXCLUDED.description);

INSERT INTO book_category (book_id, category_id)
SELECT b.id, c.id
FROM book b
JOIN category c ON (
  (b.isbn IN ('978-0-670-82460-4', '978-0-00-654839-0', '978-81-7223-060-3', '978-0-670-91958-8', '978-0-224-02823-7', '978-0-14-302988-5') AND c.name = 'Indian Literature')
  OR (b.isbn = '978-0-14-302988-5' AND c.name = 'Coming of Age')
  OR (b.isbn = '978-0-451-52493-5' AND c.name IN ('Dystopian', 'Classic Literature', 'Fiction'))
  OR (b.isbn = '978-0-06-112008-4' AND c.name IN ('Classic Literature', 'Coming of Age', 'Fiction'))
  OR (b.isbn = '978-0-7432-7356-5' AND c.name IN ('Classic Literature', 'Fiction'))
  OR (b.isbn = '978-0-441-17271-9' AND c.name IN ('Science Fiction', 'Fiction'))
  OR (b.isbn = '978-0-14-043908-3' AND c.name IN ('Mystery & Crime', 'Classic Literature'))
  OR (b.isbn = '978-1-449-37332-0' AND c.name = 'Computer Science')
  OR (b.isbn = '978-0-13-235088-4' AND c.name = 'Computer Science')
  OR (b.isbn = '978-0-06-231609-7' AND c.name = 'History')
  OR (b.isbn = '978-0-374-53355-7' AND c.name = 'Psychology')
  OR (b.isbn = '978-0-345-53943-4' AND c.name = 'Science')
)
ON CONFLICT DO NOTHING;

COMMIT;
