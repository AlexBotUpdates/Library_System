'use strict';

const db = require('../config/db');

async function listBooks({
  q,
  title,
  author,
  language,
  category,
  branchId,
  availableOnly = false,
  isActive = true,
  limit = 20,
  offset = 0,
}) {
  const conditions = [];
  const params = [];
  let paramIdx = 1;

  if (isActive !== null && isActive !== undefined && isActive !== 'all') {
    conditions.push(`b.is_active = $${paramIdx++}`);
    params.push(Boolean(isActive));
  }

  if (q && q.trim()) {
    const term = `%${q.trim()}%`;
    conditions.push(`(
      b.title ILIKE $${paramIdx} OR
      b.description ILIKE $${paramIdx} OR
      b.isbn ILIKE $${paramIdx} OR
      EXISTS (
        SELECT 1 FROM book_author ba
        JOIN author a ON a.id = ba.author_id
        WHERE ba.book_id = b.id AND a.name ILIKE $${paramIdx}
      )
    )`);
    params.push(term);
    paramIdx++;
  }

  if (title && title.trim()) {
    conditions.push(`b.title ILIKE $${paramIdx++}`);
    params.push(`%${title.trim()}%`);
  }

  if (language && language.trim()) {
    conditions.push(`b.language ILIKE $${paramIdx++}`);
    params.push(language.trim());
  }

  if (author && author.trim()) {
    conditions.push(`EXISTS (
      SELECT 1 FROM book_author ba
      JOIN author a ON a.id = ba.author_id
      WHERE ba.book_id = b.id AND a.name ILIKE $${paramIdx++}
    )`);
    params.push(`%${author.trim()}%`);
  }

  if (category && category.trim()) {
    conditions.push(`EXISTS (
      SELECT 1 FROM book_category bc
      JOIN category c ON c.id = bc.category_id
      WHERE bc.book_id = b.id AND (c.name ILIKE $${paramIdx} OR c.id::text = $${paramIdx})
    )`);
    params.push(category.trim());
    paramIdx++;
  }

  if (branchId) {
    conditions.push(`EXISTS (
      SELECT 1 FROM book_copy bc
      WHERE bc.book_id = b.id AND bc.branch_id = $${paramIdx++} AND bc.is_active = TRUE
    )`);
    params.push(parseInt(branchId, 10));
  }

  if (availableOnly) {
    conditions.push(`EXISTS (
      SELECT 1 FROM book_copy bc
      WHERE bc.book_id = b.id
        AND bc.is_active = TRUE
        AND bc.status = 'AVAILABLE'
        AND NOT EXISTS (
          SELECT 1 FROM issue i
          WHERE i.copy_id = bc.id AND i.status IN ('ACTIVE', 'OVERDUE')
        )
    )`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countSql = `SELECT COUNT(*)::int AS total FROM book b ${whereClause}`;
  const countRes = await db.query(countSql, params);
  const total = countRes.rows[0]?.total || 0;

  const dataSql = `
    SELECT
      b.id,
      b.isbn,
      b.title,
      b.language,
      b.publisher,
      b.publish_year,
      b.description,
      b.cover_url,
      b.is_active,
      b.created_at,
      b.updated_at,
      COALESCE(
        (SELECT json_agg(json_build_object('id', a.id, 'name', a.name))
         FROM book_author ba
         JOIN author a ON a.id = ba.author_id
         WHERE ba.book_id = b.id), '[]'::json
      ) AS authors,
      COALESCE(
        (SELECT json_agg(json_build_object('id', c.id, 'name', c.name))
         FROM book_category bc
         JOIN category c ON c.id = bc.category_id
         WHERE bc.book_id = b.id), '[]'::json
      ) AS categories,
      COALESCE(
        (SELECT COUNT(*)::int
         FROM book_copy bc
         WHERE bc.book_id = b.id
           AND bc.is_active = TRUE
           AND bc.status != 'DECOMMISSIONED'), 0
      ) AS total_copies,
      COALESCE(
        (SELECT COUNT(*)::int
         FROM book_copy bc
         WHERE bc.book_id = b.id
           AND bc.is_active = TRUE
           AND bc.status = 'AVAILABLE'
           AND NOT EXISTS (
             SELECT 1 FROM issue i
             WHERE i.copy_id = bc.id AND i.status IN ('ACTIVE', 'OVERDUE')
           )), 0
      ) AS available_copies
    FROM book b
    ${whereClause}
    ORDER BY b.id DESC
    LIMIT $${paramIdx++} OFFSET $${paramIdx++}
  `;

  const parsedLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
  const parsedOffset = Math.max(0, parseInt(offset, 10) || 0);
  const dataParams = [...params, parsedLimit, parsedOffset];

  const dataRes = await db.query(dataSql, dataParams);

  return {
    items: dataRes.rows,
    pagination: {
      total,
      limit: parsedLimit,
      offset: parsedOffset,
      page: Math.floor(parsedOffset / parsedLimit) + 1,
      totalPages: Math.ceil(total / parsedLimit),
    },
  };
}

async function getBookById(id) {
  const sql = `
    SELECT
      b.id,
      b.isbn,
      b.title,
      b.language,
      b.publisher,
      b.publish_year,
      b.description,
      b.cover_url,
      b.is_active,
      b.created_at,
      b.updated_at,
      COALESCE(
        (SELECT json_agg(json_build_object('id', a.id, 'name', a.name))
         FROM book_author ba
         JOIN author a ON a.id = ba.author_id
         WHERE ba.book_id = b.id), '[]'::json
      ) AS authors,
      COALESCE(
        (SELECT json_agg(json_build_object('id', c.id, 'name', c.name))
         FROM book_category bc
         JOIN category c ON c.id = bc.category_id
         WHERE bc.book_id = b.id), '[]'::json
      ) AS categories,
      COALESCE(
        (SELECT COUNT(*)::int
         FROM book_copy bc
         WHERE bc.book_id = b.id
           AND bc.is_active = TRUE
           AND bc.status != 'DECOMMISSIONED'), 0
      ) AS total_copies,
      COALESCE(
        (SELECT COUNT(*)::int
         FROM book_copy bc
         WHERE bc.book_id = b.id
           AND bc.is_active = TRUE
           AND bc.status = 'AVAILABLE'
           AND NOT EXISTS (
             SELECT 1 FROM issue i
             WHERE i.copy_id = bc.id AND i.status IN ('ACTIVE', 'OVERDUE')
           )), 0
      ) AS available_copies
    FROM book b
    WHERE b.id = $1
  `;

  const res = await db.query(sql, [id]);
  if (res.rowCount === 0) return null;
  const book = res.rows[0];

  if (
    book.isbn &&
    (!book.description || book.description.trim().length < 25 || !book.publisher || !book.cover_url)
  ) {
    try {
      const cleanIsbn = String(book.isbn).replace(/[^0-9Xx]/g, '');
      if (cleanIsbn) {
        const key = `ISBN:${cleanIsbn}`;
        const olRes = await fetch(
          `https://openlibrary.org/api/books?bibkeys=${encodeURIComponent(key)}&format=json&jscmd=data`,
          { signal: AbortSignal.timeout(3000) }
        );
        if (olRes.ok) {
          const olJson = await olRes.json();
          const olData = olJson?.[key];
          if (olData) {
            const olPublisher = !book.publisher ? olData.publishers?.[0]?.name || null : null;
            const olCover = !book.cover_url
              ? olData.cover?.large || olData.cover?.medium || olData.cover?.small || null
              : null;
            const subjects = Array.isArray(olData.subjects)
              ? olData.subjects.slice(0, 8).map((s) => s.name).filter(Boolean)
              : [];
            const rawDesc =
              (typeof olData.notes === 'string' ? olData.notes : olData.notes?.value) ||
              olData.excerpts?.[0]?.text ||
              (subjects.length > 0 ? `Subjects: ${subjects.join(', ')}` : null);
            const olDescription =
              !book.description || book.description.trim().length < 25 ? rawDesc : null;

            if (olDescription || olPublisher || olCover) {
              const upd = await db.query(
                `UPDATE book
                 SET description = COALESCE($1, description),
                     publisher   = COALESCE($2, publisher),
                     cover_url   = COALESCE($3, cover_url),
                     updated_at  = NOW()
                 WHERE id = $4
                 RETURNING description, publisher, cover_url, updated_at`,
                [olDescription, olPublisher, olCover, book.id]
              );
              if (upd.rowCount > 0) {
                book.description = upd.rows[0].description;
                book.publisher = upd.rows[0].publisher;
                book.cover_url = upd.rows[0].cover_url;
                book.updated_at = upd.rows[0].updated_at;
              }
            }
            if (subjects.length > 0) book.subjects = subjects;
            if (typeof olData.number_of_pages === 'number') book.page_count = olData.number_of_pages;
          }
        }
      }
    } catch {
    }
  }

  const copiesSql = `
    SELECT
      bc.id,
      bc.book_id,
      bc.branch_id,
      lb.name AS branch_name,
      a.city  AS branch_city,
      bc.barcode,
      bc.condition,
      bc.status,
      bc.is_active,
      bc.created_at,
      bc.updated_at,
      (
        bc.is_active = TRUE
        AND bc.status = 'AVAILABLE'
        AND NOT EXISTS (
          SELECT 1 FROM issue i
          WHERE i.copy_id = bc.id AND i.status IN ('ACTIVE', 'OVERDUE')
        )
      ) AS is_available
    FROM book_copy bc
    JOIN library_branch lb ON lb.id = bc.branch_id
    JOIN address a ON a.id = lb.address_id
    WHERE bc.book_id = $1 AND bc.is_active = TRUE
    ORDER BY lb.name ASC, bc.id ASC
  `;

  const copiesRes = await db.query(copiesSql, [id]);
  book.copies = copiesRes.rows;

  const branchMap = new Map();
  for (const c of book.copies) {
    if (!branchMap.has(c.branch_id)) {
      branchMap.set(c.branch_id, {
        branchId: c.branch_id,
        branchName: c.branch_name,
        totalCopies: 0,
        availableCopies: 0,
      });
    }
    const bEntry = branchMap.get(c.branch_id);
    if (c.status !== 'DECOMMISSIONED') bEntry.totalCopies++;
    if (c.is_available) bEntry.availableCopies++;
  }
  book.branches = Array.from(branchMap.values());

  return book;
}

async function createBook({
  title,
  isbn,
  language = 'English',
  publisher,
  publishYear,
  description,
  coverUrl,
  authorIds = [],
  authorNames = [],
  categoryIds = [],
  categoryNames = [],
}) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    if (isbn && isbn.trim()) {
      const existing = await client.query('SELECT id FROM book WHERE isbn = $1', [isbn.trim()]);
      if (existing.rowCount > 0) {
        const err = new Error('A book with this ISBN already exists.');
        err.status = 409;
        throw err;
      }
    }

    const insertBookSql = `
      INSERT INTO book (
        title, isbn, language, publisher, publish_year, description, cover_url
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `;
    const bookRes = await client.query(insertBookSql, [
      title.trim(),
      isbn && isbn.trim() ? isbn.trim() : null,
      language ? language.trim() : 'English',
      publisher ? publisher.trim() : null,
      publishYear ? parseInt(publishYear, 10) : null,
      description ? description.trim() : null,
      coverUrl ? coverUrl.trim() : null,
    ]);
    const book = bookRes.rows[0];

    const finalAuthorIds = new Set(authorIds.map((id) => parseInt(id, 10)));
    for (const name of authorNames) {
      if (name && name.trim()) {
        const aRes = await client.query(
          `INSERT INTO author (name) VALUES ($1)
           ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
           RETURNING id`,
          [name.trim()]
        );
        finalAuthorIds.add(aRes.rows[0].id);
      }
    }

    for (const aId of finalAuthorIds) {
      await client.query(
        'INSERT INTO book_author (book_id, author_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [book.id, aId]
      );
    }

    const finalCategoryIds = new Set(categoryIds.map((id) => parseInt(id, 10)));
    for (const cName of categoryNames) {
      if (cName && cName.trim()) {
        const cRes = await client.query(
          `INSERT INTO category (name) VALUES ($1)
           ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
           RETURNING id`,
          [cName.trim()]
        );
        finalCategoryIds.add(cRes.rows[0].id);
      }
    }

    for (const cId of finalCategoryIds) {
      await client.query(
        'INSERT INTO book_category (book_id, category_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [book.id, cId]
      );
    }

    await client.query('COMMIT');
    return getBookById(book.id);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function updateBook(id, fields) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const current = await client.query('SELECT * FROM book WHERE id = $1', [id]);
    if (current.rowCount === 0) {
      const err = new Error('Book not found.');
      err.status = 404;
      throw err;
    }

    if (fields.isbn && fields.isbn.trim() && fields.isbn.trim() !== current.rows[0].isbn) {
      const clash = await client.query('SELECT id FROM book WHERE isbn = $1 AND id != $2', [
        fields.isbn.trim(),
        id,
      ]);
      if (clash.rowCount > 0) {
        const err = new Error('A book with this ISBN already exists.');
        err.status = 409;
        throw err;
      }
    }

    const updates = [];
    const params = [];
    let pIdx = 1;

    const allowed = [
      'title',
      'isbn',
      'language',
      'publisher',
      'publish_year',
      'description',
      'cover_url',
      'is_active',
    ];

    const mapping = {
      title: fields.title !== undefined ? fields.title.trim() : undefined,
      isbn: fields.isbn !== undefined ? (fields.isbn ? fields.isbn.trim() : null) : undefined,
      language: fields.language !== undefined ? fields.language.trim() : undefined,
      publisher: fields.publisher !== undefined ? (fields.publisher ? fields.publisher.trim() : null) : undefined,
      publish_year: fields.publishYear !== undefined ? (fields.publishYear ? parseInt(fields.publishYear, 10) : null) : undefined,
      description: fields.description !== undefined ? (fields.description ? fields.description.trim() : null) : undefined,
      cover_url: fields.coverUrl !== undefined ? (fields.coverUrl ? fields.coverUrl.trim() : null) : undefined,
      is_active: fields.isActive !== undefined ? Boolean(fields.isActive) : undefined,
    };

    for (const col of allowed) {
      if (mapping[col] !== undefined) {
        updates.push(`${col} = $${pIdx++}`);
        params.push(mapping[col]);
      }
    }

    if (updates.length > 0) {
      params.push(id);
      await client.query(
        `UPDATE book SET ${updates.join(', ')}, updated_at = NOW() WHERE id = $${pIdx}`,
        params
      );
    }

    if (fields.authorIds !== undefined || fields.authorNames !== undefined) {
      await client.query('DELETE FROM book_author WHERE book_id = $1', [id]);
      const finalAuthorIds = new Set((fields.authorIds || []).map((aId) => parseInt(aId, 10)));
      for (const name of fields.authorNames || []) {
        if (name && name.trim()) {
          const aRes = await client.query(
            `INSERT INTO author (name) VALUES ($1)
             ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
             RETURNING id`,
            [name.trim()]
          );
          finalAuthorIds.add(aRes.rows[0].id);
        }
      }
      for (const aId of finalAuthorIds) {
        await client.query(
          'INSERT INTO book_author (book_id, author_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [id, aId]
        );
      }
    }

    if (fields.categoryIds !== undefined || fields.categoryNames !== undefined) {
      await client.query('DELETE FROM book_category WHERE book_id = $1', [id]);
      const finalCategoryIds = new Set((fields.categoryIds || []).map((cId) => parseInt(cId, 10)));
      for (const cName of fields.categoryNames || []) {
        if (cName && cName.trim()) {
          const cRes = await client.query(
            `INSERT INTO category (name) VALUES ($1)
             ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
             RETURNING id`,
            [cName.trim()]
          );
          finalCategoryIds.add(cRes.rows[0].id);
        }
      }
      for (const cId of finalCategoryIds) {
        await client.query(
          'INSERT INTO book_category (book_id, category_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [id, cId]
        );
      }
    }

    await client.query('COMMIT');
    return getBookById(id);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function deactivateBook(id) {
  const res = await db.query(
    `UPDATE book SET is_active = FALSE, updated_at = NOW()
     WHERE id = $1
     RETURNING id, title, is_active, updated_at`,
    [id]
  );
  if (res.rowCount === 0) {
    const err = new Error('Book not found.');
    err.status = 404;
    throw err;
  }
  return res.rows[0];
}

async function getFilterOptions() {
  const [langRes, catRes, authorRes] = await Promise.all([
    db.query(`SELECT DISTINCT language FROM book WHERE is_active = TRUE ORDER BY language ASC`),
    db.query(`SELECT id, name FROM category ORDER BY name ASC`),
    db.query(`SELECT id, name FROM author ORDER BY name ASC`),
  ]);

  return {
    languages: langRes.rows.map((r) => r.language),
    categories: catRes.rows,
    authors: authorRes.rows,
  };
}

module.exports = {
  listBooks,
  getBookById,
  createBook,
  updateBook,
  deactivateBook,
  getFilterOptions,
};
