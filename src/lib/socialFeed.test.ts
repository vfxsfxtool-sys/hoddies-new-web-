import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_HOODIES } from './catalog';
import {
  DEFAULT_INSTAGRAM_POSTS,
  enrichInstagramPostsWithCatalog,
  filterInstagramPosts,
  resolveSocialPostProduct,
} from './socialFeed';

test('DEFAULT_INSTAGRAM_POSTS provides curated local ZORVIQUE lookbook tiles', () => {
  assert.equal(DEFAULT_INSTAGRAM_POSTS.length, 6);
  for (const post of DEFAULT_INSTAGRAM_POSTS) {
    assert.ok(post.id);
    assert.ok(post.handle.startsWith('@'));
    assert.ok(post.imageUrl.startsWith('/src/assets/images/'));
    assert.ok(post.alt.length > 10);
    assert.ok(post.likesCount > 0);
  }
});

test('filterInstagramPosts filters between all, street, and atelier categories cleanly', () => {
  const all = filterInstagramPosts(DEFAULT_INSTAGRAM_POSTS, 'all');
  const street = filterInstagramPosts(DEFAULT_INSTAGRAM_POSTS, 'street');
  const atelier = filterInstagramPosts(DEFAULT_INSTAGRAM_POSTS, 'atelier');

  assert.equal(all.length, 6);
  assert.equal(street.length, 4);
  assert.equal(atelier.length, 2);
  assert.ok(street.every((p) => p.category === 'street'));
  assert.ok(atelier.every((p) => p.category === 'atelier'));
});

test('resolveSocialPostProduct and enrichInstagramPostsWithCatalog bind live catalog pricing', () => {
  const enriched = enrichInstagramPostsWithCatalog(DEFAULT_INSTAGRAM_POSTS, INITIAL_HOODIES);
  assert.equal(enriched[0].productName, 'Kora');
  assert.equal(enriched[0].productPricePkr, 9800);

  const fallback = resolveSocialPostProduct(
    { ...DEFAULT_INSTAGRAM_POSTS[0], productId: 'non-existent', productName: 'Missing' },
    INITIAL_HOODIES
  );
  assert.equal(fallback?.id, INITIAL_HOODIES[0].id);
});
