import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { db, createTestDatabase, setActiveDatabase, resetActiveDatabase, TestDatabaseFixture } from './db';

let fixture: TestDatabaseFixture | undefined;

beforeEach(() => {
  fixture = createTestDatabase();
  setActiveDatabase(fixture.db);
});

afterEach(() => {
  if (fixture) {
    fixture.cleanup();
    fixture = undefined;
  }
  resetActiveDatabase();
});

test('CoinWallet: getOrCreateCoinWallet provides initial welcome bonus idempotently', () => {
  const testUserId = `test-user-wallet-${Date.now()}`;
  const wallet1 = db.getOrCreateCoinWallet(testUserId);
  assert.ok(wallet1.balance >= 50);

  // Calling again should return the same wallet without duplicating bonus
  const wallet2 = db.getOrCreateCoinWallet(testUserId);
  assert.equal(wallet1.balance, wallet2.balance);
});

test('awardCoins: awards coins and enforces idempotency key', () => {
  const testUserId = `test-user-award-${Date.now()}`;
  const initialWallet = db.getOrCreateCoinWallet(testUserId);
  const initialBalance = initialWallet.balance;

  const idempotencyKey = `quiz:q-unique-1:${testUserId}`;

  // First time: must succeed and add coins
  const res1 = db.awardCoins(
    testUserId,
    10,
    'EARN_QUIZ',
    'q-unique-1',
    'challenge',
    'Jawaban kuis benar pertama kali',
    idempotencyKey
  );
  assert.equal(res1.success, true);
  assert.equal(res1.wallet.balance, initialBalance + 10);

  // Second time with identical key: must be rejected as duplicate, balance unchanged
  const res2 = db.awardCoins(
    testUserId,
    10,
    'EARN_QUIZ',
    'q-unique-1',
    'challenge',
    'Jawaban kuis kedua kali',
    idempotencyKey
  );
  assert.equal(res2.success, false);
  assert.equal(res2.duplicate, true);
  assert.equal(res2.wallet.balance, initialBalance + 10);
});

test('deductCoins: deducts when balance is sufficient and prevents negative balance', () => {
  const testUserId = `test-user-deduct-${Date.now()}`;
  const wallet = db.getOrCreateCoinWallet(testUserId);

  // Try to deduct more than balance: must fail
  const overDeduct = db.deductCoins(
    testUserId,
    wallet.balance + 9999,
    'BUY_ACCESSORY',
    'acc-expensive',
    'shop',
    'Pembelian melebihi saldo'
  );
  assert.equal(overDeduct.success, false);
  assert.ok(overDeduct.error?.includes('tidak mencukupi'));
  assert.ok(db.getOrCreateCoinWallet(testUserId).balance >= 0);

  const initialBal = wallet.balance;
  // Deduct affordable amount
  const validDeduct = db.deductCoins(
    testUserId,
    20,
    'BUY_ACCESSORY',
    'acc-hat-1',
    'shop',
    'Beli topi'
  );
  assert.equal(validDeduct.success, true);
  assert.equal(validDeduct.wallet?.balance, initialBal - 20);
});

test('buyAccessory: manages purchase, inventory, and prevents duplicate purchases', () => {
  const testUserId = `test-user-buy-${Date.now()}`;
  db.awardCoins(testUserId, 500, 'ADMIN_ADJUST', 'test', 'admin', 'Test fund');

  const catalog = db.getAccessoryCatalog(true);
  assert.ok(catalog.length > 0);
  const targetItem = catalog[0];

  // Purchase item first time
  const buyRes1 = db.buyAccessory(testUserId, targetItem.id);
  assert.equal(buyRes1.success, true);
  assert.equal(db.hasUserAccessory(testUserId, targetItem.id), true);

  // Try buying same item again: must be rejected
  const buyRes2 = db.buyAccessory(testUserId, targetItem.id);
  assert.equal(buyRes2.success, false);
  assert.equal(buyRes2.error, 'Kamu sudah memiliki aksesoris ini di inventory.');
});

test('equipAccessory & slot exclusivity: replaces items in the same slot and equips cleanly', () => {
  const testUserId = `test-user-equip-${Date.now()}`;
  db.awardCoins(testUserId, 500, 'ADMIN_ADJUST', 'test', 'admin', 'Test fund');

  // Buy two different hats
  const hats = db.getAccessoryCatalog(true).filter((a) => a.slot === 'head');
  assert.ok(hats.length >= 2);
  const hat1 = hats[0];
  const hat2 = hats[1];

  db.buyAccessory(testUserId, hat1.id);
  db.buyAccessory(testUserId, hat2.id);

  // Equip hat 1
  const equip1 = db.equipAccessory(testUserId, hat1.id);
  assert.equal(equip1.success, true);
  assert.equal(equip1.equippedMap.head?.id, hat1.id);

  // Equip hat 2: should automatically replace hat 1 in head slot
  const equip2 = db.equipAccessory(testUserId, hat2.id);
  assert.equal(equip2.success, true);
  assert.equal(equip2.equippedMap.head?.id, hat2.id);

  // Unequip head slot
  const unequipRes = db.unequipAccessory(testUserId, 'head');
  assert.equal(unequipRes.success, true);
  assert.equal(unequipRes.equippedMap.head, null);

  // User still owns both hats in inventory
  assert.equal(db.hasUserAccessory(testUserId, hat1.id), true);
  assert.equal(db.hasUserAccessory(testUserId, hat2.id), true);
});

test('CapybaraProfile: updates and resets appearance safely without wiping coins or inventory', () => {
  const testUserId = `test-user-profile-${Date.now()}`;
  db.awardCoins(testUserId, 200, 'ADMIN_ADJUST', 'test', 'admin', 'Test fund');

  const profile = db.getOrCreateCapybaraProfile(testUserId);
  assert.equal(profile.name, 'Rara');

  // Update profile
  const updated = db.updateCapybaraProfile(testUserId, {
    name: 'Boba The Coder',
    defaultExpression: 'coding',
    animationPreference: 'minimal',
  });
  assert.equal(updated.name, 'Boba The Coder');
  assert.equal(updated.defaultExpression, 'coding');
  assert.equal(updated.animationPreference, 'minimal');

  // Reset appearance
  const reset = db.resetCapybaraAppearance(testUserId);
  assert.equal(reset.appearanceSettings.furColor, '#E3A871');
  assert.equal(reset.defaultExpression, 'idle');

  // Balance and wallet remain completely intact
  const wallet = db.getOrCreateCoinWallet(testUserId);
  assert.ok(wallet.balance > 0);
});

test('Reward rules: First-time quiz answer gets +10 coins; second attempt gets +0 duplicate', () => {
  const testUserId = `test-user-quiz-reward-${Date.now()}`;
  const wallet = db.getOrCreateCoinWallet(testUserId);
  const baselineBalance = wallet.balance;

  const questionId = 'ch-test-101';
  const idempotencyKey = `reward:quiz:${questionId}:${testUserId}`;

  // First time
  const rewardConfig = db.getRewardConfig();
  const rewardAmount = rewardConfig.quizCorrectFirstTime || 10;
  const res1 = db.awardCoins(
    testUserId,
    rewardAmount,
    'EARN_QUIZ',
    questionId,
    'challenge',
    'Hadiah jawaban benar pertama',
    idempotencyKey
  );
  assert.equal(res1.success, true);
  assert.equal(res1.wallet.balance, baselineBalance + rewardAmount);

  // Second attempt (duplicate idempotency key)
  const res2 = db.awardCoins(
    testUserId,
    rewardAmount,
    'EARN_QUIZ',
    questionId,
    'challenge',
    'Percobaan kedua',
    idempotencyKey
  );
  assert.equal(res2.success, false);
  assert.equal(res2.duplicate, true);
  assert.equal(res2.wallet.balance, baselineBalance + rewardAmount);
});

test('Reward rules: Module completion bonus +25 awarded first time only', () => {
  const testUserId = `test-user-mod-reward-${Date.now()}`;
  const wallet = db.getOrCreateCoinWallet(testUserId);
  const baseline = wallet.balance;

  const moduleId = 'mod-test-55';
  const key = `reward:module:${moduleId}:${testUserId}`;

  const bonusAmount = db.getRewardConfig().moduleCompletionBonus || 25;
  const award1 = db.awardCoins(
    testUserId,
    bonusAmount,
    'EARN_MODULE',
    moduleId,
    'module',
    'Bonus kelulusan pertama',
    key
  );
  assert.equal(award1.success, true);
  assert.equal(award1.wallet.balance, baseline + bonusAmount);

  // Re-submitting module pass with same key
  const award2 = db.awardCoins(
    testUserId,
    bonusAmount,
    'EARN_MODULE',
    moduleId,
    'module',
    'Bonus kelulusan kedua',
    key
  );
  assert.equal(award2.success, false);
  assert.equal(award2.duplicate, true);
  assert.equal(award2.wallet.balance, baseline + bonusAmount);
});

test('Admin Catalog & Reward Config: update reward config and soft-deactivate owned items', () => {
  // Update reward config
  const originalConfig = db.getRewardConfig();
  const updatedConfig = db.updateRewardConfig({
    quizCorrectFirstTime: 12,
    moduleCompletionBonus: 30,
  });
  assert.equal(updatedConfig.quizCorrectFirstTime, 12);
  assert.equal(updatedConfig.moduleCompletionBonus, 30);

  // Restore original config
  db.updateRewardConfig({
    quizCorrectFirstTime: originalConfig.quizCorrectFirstTime,
    moduleCompletionBonus: originalConfig.moduleCompletionBonus,
  });

  // Create an accessory item
  const item = db.createAccessoryItem({
    name: 'Topi Uji Coba Admin',
    description: 'Topi tes unit test',
    category: 'Topi',
    slot: 'head',
    price: 45,
    assetReference: 'hat_beanie',
    rarity: 'COMMON',
    isActive: true,
    orderIndex: 99,
  });
  assert.ok(item.id);

  // A student buys it
  const studentId = `test-user-admin-buy-${Date.now()}`;
  db.awardCoins(studentId, 100, 'ADMIN_ADJUST', 'test', 'admin', 'Fund');
  const buyRes = db.buyAccessory(studentId, item.id);
  assert.equal(buyRes.success, true);

  // Admin deletes item: because it is owned by a student, it should be soft-deactivated (isActive: false)
  const delRes = db.deleteAccessoryItem(item.id);
  assert.equal(delRes, true);

  const foundItem = db.getAccessoryById(item.id);
  assert.ok(foundItem);
  assert.equal(foundItem.isActive, false);

  // Student still retains it in inventory
  assert.equal(db.hasUserAccessory(studentId, item.id), true);
});
