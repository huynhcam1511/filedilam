import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INDUSTRY_CATEGORIES_L1,
  INDUSTRY_CATEGORIES_L1_MAP,
  INDUSTRY_CATALOG_L2,
  INDUSTRY_CATALOG_L2_MAP,
  INDUSTRY_PRESETS,
  TICKET_STATUSES,
  LEGACY_INDUSTRY_ALIAS,
  UI_MERGED_INDUSTRY_ALIAS,
  getL2IndustriesByL1,
  getIndustryPreset,
  normalizeIndustryId,
  resolveIndustryPreset,
  getDefaultBusinessTypesForIndustry,
  resolveWorkspaceBusinessTypes,
} from './industryPresets.js';
import { getDefaultCatalogs } from './masterCatalogs.js';

const EXPECTED_L1_IND_CODES = {
  retail_fnb: 'IND-482910',
  restaurant: 'IND-594820',
  central_kitchen: 'IND-681504',
  grocery: 'IND-195482',
  fashion: 'IND-739204',
  mom_baby: 'IND-250647',
  pharmacy: 'IND-417935',
  spa_salon: 'IND-519037',
  wedding: 'IND-368145',
  electronics: 'IND-883512',
  garage: 'IND-936284',
  transport: 'IND-851390',
  construction: 'IND-604173',
  interior: 'IND-742859',
  rental: 'IND-274618',
  seafood_fresh: 'IND-314820',
  retail_general: 'IND-427190',
  textile_garment: 'IND-538640',
  flower_gift: 'IND-649270',
  beauty_cosmetics: 'IND-752310',
  medical_clinic: 'IND-863420',
  sports_fitness: 'IND-917530',
  books_stationery: 'IND-246810',
  jewelry_watch: 'IND-357920',
  pet_agri: 'IND-468130',
  equipment_rental: 'IND-579240',
  manufacturing_craft: 'IND-680350',
  laundry_cleaning: 'IND-791420',
  education_tutoring: 'IND-824650',
};

describe('Phase XIV & XXVII: 2-Level Industry Catalog (29 L1 + 230+ L2) & Master Catalogs', () => {
  it('defines exact 29 L1 groups with exact IND- codes and full-core hybrid flags', () => {
    assert.equal(INDUSTRY_CATEGORIES_L1.length, 29);
    assert.equal(Object.keys(INDUSTRY_CATEGORIES_L1_MAP).length, 29);

    const seenIds = new Set();
    const seenCodes = new Set();
    for (const l1 of INDUSTRY_CATEGORIES_L1) {
      assert.ok(l1.id && !seenIds.has(l1.id), `Duplicate or missing L1 id: ${l1.id}`);
      seenIds.add(l1.id);
      assert.equal(l1.indCode, EXPECTED_L1_IND_CODES[l1.id], `Unexpected indCode for ${l1.id}`);
      assert.ok(!seenCodes.has(l1.indCode), `Duplicate indCode: ${l1.indCode}`);
      seenCodes.add(l1.indCode);
      assert.equal(l1.enableRecipe, true, `${l1.id} enableRecipe`);
      assert.equal(l1.enableShifts, true, `${l1.id} enableShifts`);
      assert.equal(l1.hasBom, true, `${l1.id} hasBom`);
      assert.equal(l1.customersLabel, 'Công nợ KH & NCC');
      assert.ok(l1.defaultShopName);
      assert.ok(l1.shortDesc);
      assert.ok(l1.itemPlaceholder);
      assert.ok(l1.variantPlaceholder);
      assert.ok(l1.orderTargetLabel);
      assert.ok(l1.orderTargetPlaceholder);
    }
  });

  it('defines 200+ L2 industries mapped to valid L1 groups with no phế liệu and required group placements', () => {
    assert.ok(INDUSTRY_CATALOG_L2.length >= 200, `Expected >= 200 L2 entries, got ${INDUSTRY_CATALOG_L2.length}`);

    const seenL2Ids = new Set();
    for (const l2 of INDUSTRY_CATALOG_L2) {
      assert.ok(l2.id && !seenL2Ids.has(l2.id), `Duplicate or missing L2 id: ${l2.id}`);
      seenL2Ids.add(l2.id);
      assert.ok(INDUSTRY_CATEGORIES_L1_MAP[l2.l1Id], `L2 ${l2.id} references invalid L1 ${l2.l1Id}`);
      assert.equal(INDUSTRY_CATALOG_L2_MAP[l2.id], l2);
      assert.ok(l2.name);
      assert.ok(l2.keywords);
      assert.ok(l2.unitDefault);
      assert.ok(l2.demoBaseId);
      assert.ok(l2.defaultShopName);
      assert.ok(l2.shortDesc);
      assert.ok(l2.itemPlaceholder);
      assert.ok(l2.variantPlaceholder);
      assert.ok(l2.orderTargetLabel);
      assert.ok(l2.orderTargetPlaceholder);
      assert.equal(l2.enableRecipe, true);
      assert.equal(l2.enableShifts, true);
      assert.equal(l2.hasBom, true);

      const combined = `${l2.id} ${l2.name} ${l2.keywords}`.toLowerCase();
      assert.equal(/phế liệu|phe lieu|ve chai/.test(combined), false, `Disallowed phế liệu in ${l2.id}`);
    }

    for (const l1 of INDUSTRY_CATEGORIES_L1) {
      assert.equal(/phế liệu|phe lieu/.test(l1.name.toLowerCase()), false);
      assert.ok(getL2IndustriesByL1(l1.id).length >= 1, `${l1.id} should have >= 1 L2 item`);
    }

    // Required placements from SPEC.md §2.2
    assert.equal(INDUSTRY_CATALOG_L2_MAP.bonsai_ornamental.l1Id, 'flower_gift');
    assert.equal(INDUSTRY_CATALOG_L2_MAP.seafood_depot.l1Id, 'seafood_fresh');
    assert.equal(INDUSTRY_CATALOG_L2_MAP.trend_gift_shop.l1Id, 'retail_general');
    assert.equal(INDUSTRY_CATALOG_L2_MAP.fabric_wholesale.l1Id, 'textile_garment');
  });

  it('resolves L1, L2, legacy aliases, UI merged aliases, and customIndustryName cleanly', () => {
    // L1 resolution
    const seafood = resolveIndustryPreset('seafood_fresh');
    assert.equal(seafood.id, 'seafood_fresh');
    assert.equal(seafood.indCode, 'IND-314820');
    assert.equal(seafood.isCustom, false);

    // L2 resolution
    const photobooth = resolveIndustryPreset('event_photobooth');
    assert.equal(photobooth.id, 'event_photobooth');
    assert.equal(photobooth.l1Id, 'wedding');
    assert.equal(photobooth.l2Id, 'event_photobooth');
    assert.equal(photobooth.hasBom, true);

    // Legacy aliases
    assert.equal(resolveIndustryPreset('cafe').id, 'coffee_tea');
    assert.equal(resolveIndustryPreset('fnb').id, 'retail_fnb');
    assert.equal(resolveIndustryPreset('camera_rental').id, 'rental');
    assert.equal(resolveIndustryPreset('wedding_rental').id, 'wedding');
    assert.equal(resolveIndustryPreset('real_estate').id, 'construction');
    assert.equal(LEGACY_INDUSTRY_ALIAS.cafe, 'coffee_tea');

    // UI merged aliases inside resolveIndustryPreset while keeping getIndustryPreset('ecom') intact
    assert.equal(UI_MERGED_INDUSTRY_ALIAS.ecom, 'retail_general');
    assert.equal(resolveIndustryPreset('ecom').id, 'retail_general');
    assert.equal(resolveIndustryPreset('cosmetics').id, 'beauty_cosmetics');
    assert.equal(resolveIndustryPreset('clinic').id, 'medical_clinic');
    assert.equal(resolveIndustryPreset('hotel_homestay').id, 'rental');
    assert.equal(resolveIndustryPreset('workshop').id, 'manufacturing_craft');

    assert.equal(getIndustryPreset('ecom').id, 'ecom');
    assert.equal(normalizeIndustryId('ecom'), 'ecom');
    assert.ok(INDUSTRY_PRESETS.retail_general);

    // Custom industry name
    const customOnly = resolveIndustryPreset('custom', '  Tiệm Đá Quý Thủ Công  ');
    assert.equal(customOnly.id, 'retail_fnb');
    assert.equal(customOnly.name, 'Tiệm Đá Quý Thủ Công');
    assert.equal(customOnly.defaultShopName, 'Tiệm Đá Quý Thủ Công');
    assert.equal(customOnly.customIndustryName, 'Tiệm Đá Quý Thủ Công');
    assert.equal(customOnly.isCustom, true);

    const customWithL1 = resolveIndustryPreset('flower_gift', 'Vườn Sen Đá Mini');
    assert.equal(customWithL1.id, 'flower_gift');
    assert.equal(customWithL1.name, 'Vườn Sen Đá Mini');
    assert.equal(customWithL1.customIndustryName, 'Vườn Sen Đá Mini');
    assert.equal(customWithL1.isCustom, true);

    // New L1/L2 default businessTypes return all 3 hybrid modes (no TM/SX/DV hard lock)
    assert.deepEqual(getDefaultBusinessTypesForIndustry('seafood_fresh'), ['commerce', 'production', 'service']);
    assert.deepEqual(getDefaultBusinessTypesForIndustry('retail_general'), ['commerce', 'production', 'service']);
    assert.deepEqual(getDefaultBusinessTypesForIndustry('event_photobooth'), ['commerce', 'production', 'service']);
  });

  it('resolves tailored master catalogs for all 27 L1 and 200+ L2 IDs without vaporware channels', () => {
    for (const l1 of INDUSTRY_CATEGORIES_L1) {
      const cat = getDefaultCatalogs(l1.id, { accountNo: '012345', bankShort: 'VCB' });
      assert.ok(cat.productCategories.length >= 4, `${l1.id} productCategories`);
      assert.ok(cat.units.length >= 4, `${l1.id} units`);
      assert.ok(cat.salesChannels.length >= 3, `${l1.id} salesChannels`);
      assert.ok(cat.expenseCategories.length >= 10, `${l1.id} expenseCategories`);
      assert.equal(cat.salesChannels.some((ch) => /GrabFood|ShopeeFood|Xanh SM/i.test(ch)), false);
    }

    for (const l2 of INDUSTRY_CATALOG_L2) {
      const cat = getDefaultCatalogs(l2.id, {});
      assert.ok(cat.productCategories.length >= 4, `${l2.id} productCategories`);
      assert.ok(cat.salesChannels.length >= 3, `${l2.id} salesChannels`);
      assert.equal(cat.salesChannels.some((ch) => /GrabFood|ShopeeFood|Xanh SM/i.test(ch)), false);
    }
  });

  it('configures enableSessionPackages, enableTicketFlow, TICKET_STATUSES, and dedicated demoBaseIds', () => {
    const expectedSessionGroups = new Set([
      'spa_salon',
      'sports_fitness',
      'medical_clinic',
      'education_tutoring',
    ]);
    const expectedTicketGroups = new Set([
      'laundry_cleaning',
      'electronics',
      'garage',
      'wedding',
      'equipment_rental',
    ]);

    for (const l1 of INDUSTRY_CATEGORIES_L1) {
      assert.equal(
        l1.enableSessionPackages,
        expectedSessionGroups.has(l1.id),
        `${l1.id} enableSessionPackages`
      );
      assert.equal(
        l1.enableTicketFlow,
        expectedTicketGroups.has(l1.id),
        `${l1.id} enableTicketFlow`
      );
    }

    // L2 inherits parent L1 flags
    assert.equal(resolveIndustryPreset('beauty_spa_skincare').enableSessionPackages, true);
    assert.equal(resolveIndustryPreset('english_language_center').enableSessionPackages, true);
    assert.equal(resolveIndustryPreset('phone_repair_shop').enableTicketFlow, true);
    assert.equal(resolveIndustryPreset('bridal_studio').enableTicketFlow, true);
    assert.equal(resolveIndustryPreset('coffee_tea').enableSessionPackages, false);
    assert.equal(resolveIndustryPreset('coffee_tea').enableTicketFlow, false);

    // Dedicated demoBaseId for laundry_cleaning and education_tutoring
    assert.equal(INDUSTRY_CATEGORIES_L1_MAP.laundry_cleaning.demoBaseId, 'laundry_cleaning');
    assert.equal(INDUSTRY_CATEGORIES_L1_MAP.education_tutoring.demoBaseId, 'education_tutoring');

    // TICKET_STATUSES exact structure with primary tone for returned
    assert.deepEqual(TICKET_STATUSES, [
      { id: 'received', label: 'Tiếp nhận', tone: 'slate' },
      { id: 'processing', label: 'Đang xử lý', tone: 'sky' },
      { id: 'ready', label: 'Chờ khách lấy', tone: 'amber' },
      { id: 'returned', label: 'Đã trả', tone: 'primary' },
    ]);
  });

  it('V.1 & V.5: maps ecom -> retail_general with channel/shipping enabled & defaults every workspace to all 3 businessTypes', () => {
    const ecomResolved = resolveIndustryPreset('ecom');
    assert.equal(ecomResolved.id, 'retail_general');
    assert.equal(ecomResolved.name, 'Shop bán lẻ tổng hợp, Hàng theo trend & Gia dụng');
    assert.equal(ecomResolved.enableChannel, true);
    assert.equal(ecomResolved.enableShipping, true);

    const legacyOnline = resolveIndustryPreset('online');
    assert.equal(legacyOnline.id, 'retail_general');
    assert.equal(legacyOnline.enableChannel, true);
    assert.equal(legacyOnline.enableShipping, true);

    // Every L1, legacy alias, and ecom defaults to all 3 hybrid business types
    for (const l1 of INDUSTRY_CATEGORIES_L1) {
      assert.deepEqual(
        getDefaultBusinessTypesForIndustry(l1.id),
        ['commerce', 'production', 'service'],
        `Default businessTypes for ${l1.id}`
      );
      assert.deepEqual(
        resolveWorkspaceBusinessTypes({ industryId: l1.id }),
        ['commerce', 'production', 'service'],
        `Workspace fallback businessTypes for ${l1.id}`
      );
    }
    assert.deepEqual(getDefaultBusinessTypesForIndustry('ecom'), ['commerce', 'production', 'service']);
    assert.deepEqual(resolveWorkspaceBusinessTypes({ industry: 'ecom' }), ['commerce', 'production', 'service']);

    // Stored workspaces with explicit businessTypes retain backwards compatibility
    assert.deepEqual(
      resolveWorkspaceBusinessTypes({ industryId: 'ecom', businessTypes: ['commerce'] }),
      ['commerce']
    );
    assert.deepEqual(
      resolveWorkspaceBusinessTypes({ industryId: 'retail_fnb', businessTypes: ['commerce', 'service'] }),
      ['commerce', 'service']
    );
  });
});
