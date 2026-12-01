'use strict';
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const db = require('../src/config/db');

async function seed() {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    console.log('Connected to DB and started transaction...');

    let branchRes = await client.query('SELECT id FROM library_branch LIMIT 1');
    let branchId;
    if (branchRes.rows.length === 0) {
      const addrRes = await client.query(
        `INSERT INTO address (street, city, state, postal_code, country)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        ['123 Library Way', 'Bangalore', 'Karnataka', '560001', 'India']
      );
      const addrId = addrRes.rows[0].id;

      const newBranch = await client.query(
        `INSERT INTO library_branch (name, address_id, phone, email, lat, lng)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        ['Central Academic Library', addrId, '+91-80-23456789', 'central@library.org', 12.9716, 77.5946]
      );
      branchId = newBranch.rows[0].id;
      console.log(`Created default branch with id: ${branchId}`);
    } else {
      branchId = branchRes.rows[0].id;
      console.log(`Using existing branch id: ${branchId}`);
    }

    const categories = [
      'Fiction',
      'Non-Fiction',
      'Computer Science',
      'Science Fiction',
      'Classic Literature',
      'Economics',
      'Philosophy',
      'History'
    ];

    const categoryMap = {};
    for (const catName of categories) {
      const res = await client.query(
        `INSERT INTO category (name)
         VALUES ($1)
         ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [catName]
      );
      categoryMap[catName] = res.rows[0].id;
    }

    const authors = [
      'George Orwell',
      'Harper Lee',
      'F. Scott Fitzgerald',
      'Frank Herbert',
      'Martin Kleppmann',
      'Robert C. Martin',
      'Yuval Noah Harari',
      'Daniel Kahneman',
      'Arthur Conan Doyle',
      'Carl Sagan'
    ];

    const authorMap = {};
    for (const authName of authors) {
      const res = await client.query(
        `INSERT INTO author (name)
         VALUES ($1)
         ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [authName]
      );
      authorMap[authName] = res.rows[0].id;
    }

    const booksData = [
      {
        isbn: '978-0451524935',
        title: '1984',
        language: 'English',
        publisher: 'Signet Classic',
        publish_year: 1949,
        description: 'A dystopian social science fiction novel and cautionary tale about totalitarianism, surveillance, and repression.',
        cover_url: 'https://images.unsplash.com/photo-1543002588-bfa74002ed7e?auto=format&fit=crop&q=80&w=600',
        author: 'George Orwell',
        category: 'Fiction'
      },
      {
        isbn: '978-0060935467',
        title: 'To Kill a Mockingbird',
        language: 'English',
        publisher: 'Harper Perennial',
        publish_year: 1960,
        description: 'The unforgettable novel of a childhood in a sleepy Southern town and the crisis of conscience that rocked it.',
        cover_url: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&q=80&w=600',
        author: 'Harper Lee',
        category: 'Fiction'
      },
      {
        isbn: '978-0743273565',
        title: 'The Great Gatsby',
        language: 'English',
        publisher: 'Scribner',
        publish_year: 1925,
        description: 'The story of the fabulously wealthy Jay Gatsby and his love for the beautiful Daisy Buchanan.',
        cover_url: 'https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&q=80&w=600',
        author: 'F. Scott Fitzgerald',
        category: 'Classic Literature'
      },
      {
        isbn: '978-0441172719',
        title: 'Dune',
        language: 'English',
        publisher: 'Chilton Books',
        publish_year: 1965,
        description: 'Set on the desert planet Arrakis, Dune is the story of the boy Paul Atreides, who would become the mysterious man known as Muad’Dib.',
        cover_url: 'https://images.unsplash.com/photo-1516979187457-637abb4f9353?auto=format&fit=crop&q=80&w=600',
        author: 'Frank Herbert',
        category: 'Science Fiction'
      },
      {
        isbn: '978-0140439076',
        title: 'The Adventures of Sherlock Holmes',
        language: 'English',
        publisher: 'Penguin Classics',
        publish_year: 1892,
        description: 'A collection of twelve short stories featuring the famous consulting detective Sherlock Holmes and Dr. John Watson.',
        cover_url: 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&q=80&w=600',
        author: 'Arthur Conan Doyle',
        category: 'Fiction'
      },
      {
        isbn: '978-1449373320',
        title: 'Designing Data-Intensive Applications',
        language: 'English',
        publisher: "O'Reilly Media",
        publish_year: 2017,
        description: 'The definitive guide to the architecture, principles, and trade-offs of modern data storage and processing systems.',
        cover_url: 'https://images.unsplash.com/photo-1532012164546-f432f2e3777f?auto=format&fit=crop&q=80&w=600',
        author: 'Martin Kleppmann',
        category: 'Computer Science'
      },
      {
        isbn: '978-0132350884',
        title: 'Clean Code: A Handbook of Agile Software Craftsmanship',
        language: 'English',
        publisher: 'Prentice Hall',
        publish_year: 2008,
        description: 'Even bad code can function. But if code isn’t clean, it can bring a development organization to its knees.',
        cover_url: 'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?auto=format&fit=crop&q=80&w=600',
        author: 'Robert C. Martin',
        category: 'Computer Science'
      },
      {
        isbn: '978-0062316097',
        title: 'Sapiens: A Brief History of Humankind',
        language: 'English',
        publisher: 'Harper',
        publish_year: 2014,
        description: 'From a renowned historian comes a groundbreaking narrative of humanity’s creation and evolution.',
        cover_url: 'https://images.unsplash.com/photo-1457369804613-52c61a468e7d?auto=format&fit=crop&q=80&w=600',
        author: 'Yuval Noah Harari',
        category: 'Non-Fiction'
      },
      {
        isbn: '978-0374533557',
        title: 'Thinking, Fast and Slow',
        language: 'English',
        publisher: 'Farrar, Straus and Giroux',
        publish_year: 2011,
        description: 'The monumental international bestseller that explores the two systems that drive the way we think—fast, intuitive, and slow, deliberate.',
        cover_url: 'https://images.unsplash.com/photo-1495446815901-a7297e633e8d?auto=format&fit=crop&q=80&w=600',
        author: 'Daniel Kahneman',
        category: 'Economics'
      },
      {
        isbn: '978-0345539434',
        title: 'Cosmos',
        language: 'English',
        publisher: 'Ballantine Books',
        publish_year: 1980,
        description: 'The story of fifteen billion years of cosmic evolution transforming matter and life into consciousness.',
        cover_url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&q=80&w=600',
        author: 'Carl Sagan',
        category: 'Non-Fiction'
      }
    ];

    let insertedBooks = 0;
    let insertedCopies = 0;

    for (let i = 0; i < booksData.length; i++) {
      const b = booksData[i];

      const bookInsert = await client.query(
        `INSERT INTO book (isbn, title, language, publisher, publish_year, description, cover_url, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
         ON CONFLICT (isbn) DO UPDATE SET
           title = EXCLUDED.title,
           description = EXCLUDED.description,
           cover_url = EXCLUDED.cover_url
         RETURNING id`,
        [b.isbn, b.title, b.language, b.publisher, b.publish_year, b.description, b.cover_url]
      );
      const bookId = bookInsert.rows[0].id;
      insertedBooks++;

      const authorId = authorMap[b.author];
      if (authorId) {
        await client.query(
          `INSERT INTO book_author (book_id, author_id)
           VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [bookId, authorId]
        );
      }

      const catId = categoryMap[b.category];
      if (catId) {
        await client.query(
          `INSERT INTO book_category (book_id, category_id)
           VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [bookId, catId]
        );
      }

      for (let c = 1; c <= 2; c++) {
        const barcode = `BC-${String(bookId).padStart(4, '0')}-${c}`;
        const copyInsert = await client.query(
          `INSERT INTO book_copy (book_id, branch_id, barcode, condition, status, is_active)
           VALUES ($1, $2, $3, 'GOOD', 'AVAILABLE', TRUE)
           ON CONFLICT (barcode) DO UPDATE SET
             status = 'AVAILABLE',
             is_active = TRUE
           RETURNING id`,
          [bookId, branchId, barcode]
        );
        insertedCopies++;
      }
    }

    await client.query('COMMIT');
    console.log(`Successfully seeded ${insertedBooks} books and ${insertedCopies} physical copies.`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Seeding transaction failed:', err);
    throw err;
  } finally {
    client.release();
    process.exit(0);
  }
}

seed();
