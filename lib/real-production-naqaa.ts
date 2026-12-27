import type {
  Data,
  IProductInput,
  ISettingInput,
  IUserInput,
  IWebPageInput,
} from "@/types";
import { i18n } from "@/i18n-config";
import { normalizeSaudiPhone } from "./phone";
import { isProductExpired, normalizeExpiryDate } from "./product-expiry";

/**
 * Single source of truth for the production seed: the Naqaa catalogue plus
 * the three HDH skincare products, together with production settings, legal
 * pages, templates and the readiness validator.
 */

type NaqaaCatalogItem = Pick<
  IProductInput,
  "name" | "brand" | "category" | "description" | "price" | "countInStock"
> & {
  barcode?: string;
  taxCategory: "S" | "Z";
  expiryDate?: string;
  slug?: string;
  images?: string[];
  listPrice?: number;
  lowStockThreshold?: number;
  weight?: number;
  tags?: string[];
};

// Prices and stock come from the final worksheet of product-sheets.xlsx.
// Each source below identifies the listing used for its local product image.
// Workbook rows pending a matching photo or product confirmation:
// 18, 23, 45, 58, 75, 76, 80, 86, 101, 115, 126, 131.
const catalog: NaqaaCatalogItem[] = [
  // Row 2 — https://banulifestyle.com/en/lakme-hair-color-collage-purple-0-20-60ml/p1527498460
  {
    barcode: "8429421202015",
    name: "Lakmé Collage Violet Hair Color 0/20, 60 ml",
    brand: "Lakmé",
    category: "Hair Care",
    description:
      "Violet mix-tone coloring cream from the Lakmé Collage range, in shade 0/20.",
    price: 24,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 3 — https://daralamirat.com.sa/en/lakme-collage-hair-dye-1017/p1384314358
  {
    barcode: "8429421299473",
    name: "Lakmé Collage Platinum Ash Blue Blonde Hair Color 10/17, 60 ml",
    brand: "Lakmé",
    category: "Hair Care",
    description:
      "Permanent coloring cream in Lakmé Collage shade 10/17, platinum ash blue blonde.",
    price: 24,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 4 — https://www.adamonline.com/en/product/221856-tempo-cool-fever-children-1-years-4pcs
  {
    barcode: "6224007240281",
    name: "Tempo Cool Cooling Gel Sheets, 4 Pack",
    brand: "Tempo Cool",
    category: "Health Care",
    description: "A pack of four ready-to-use cooling gel sheets.",
    price: 18,
    countInStock: 9,
    taxCategory: "Z",
  },
  // Row 5 — https://beautyhealth.sa/en/product/TINT-PRD-MRBHQTI7-19F502
  {
    barcode: "6905682136549",
    name: "Ever Star Makeup Remover Wipes, 30 Pack",
    brand: "Ever Star",
    category: "BEAUTY",
    description:
      "Facial wipes for removing makeup, including mascara. Contains 30 wipes.",
    price: 11,
    countInStock: 6,
    taxCategory: "S",
  },
  // Row 6 — https://asrar-co.com/en/m-beauty-firming-mask/p585299617
  {
    barcode: "8809462429310",
    name: "M Beauty Lift Up Face Firming Mask",
    brand: "M Beauty",
    category: "BEAUTY",
    description: "A single-use facial mask from the M Beauty Lift Up range.",
    price: 12,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 7 — https://sts-stores.com/en/welloxon-hair-color-herbal-60percent-20-vol-60ml/p1904471520
  {
    barcode: "40568201",
    name: "Wella Welloxon Herbal 6% Developer, 60 ml",
    brand: "Wella",
    category: "Hair Care",
    description: "A 6% (20 volume) hair color developer in a 60 ml bottle.",
    price: 9,
    countInStock: 6,
    taxCategory: "S",
  },
  // Row 8 — https://promise.com.sa/ar/welloxon-hair-color-herbal-9-30vol-60ml/p229906764
  {
    barcode: "4056800031191",
    name: "Wella Welloxon Herbal 9% Developer, 60 ml",
    brand: "Wella",
    category: "Hair Care",
    description: "A 9% (30 volume) hair color developer in a 60 ml bottle.",
    price: 9,
    countInStock: 6,
    taxCategory: "S",
  },
  // Row 9 — https://www.nahdionline.com/en-sa/fitty-dent-super-clean-32-tab/pdp/100465278
  {
    barcode: "9002240000360",
    name: "Fittydent Super Cleansing Tablets, 32 Pack",
    brand: "Fittydent",
    category: "Oral Care",
    description:
      "Effervescent tablets designed for soaking and cleaning dentures. Contains 32 tablets.",
    price: 42,
    countInStock: 2,
    taxCategory: "S",
  },
  // Row 10 — https://www.garnierarabia.com/en/about-our-brands/skinactive/fast-bright/fast-bright-night-cream
  {
    barcode: "3610340640544",
    name: "Garnier SkinActive Fast Bright Vitamin C Night Cream, 50 ml",
    brand: "Garnier",
    category: "BEAUTY",
    description:
      "Vitamin C face cream from Garnier’s SkinActive Fast Bright nighttime skincare range.",
    price: 35,
    countInStock: 3,
    taxCategory: "S",
    expiryDate: "2030-10-10",
  },
  // Row 11 — https://mohmdpharmacy.com/en/shop/407209-nunu-baby-shampoo-200ml-11696
  {
    barcode: "6281053211900",
    name: "Nunu Baby Shampoo, 200 ml",
    brand: "Nunu",
    category: "Baby Care",
    description:
      "Tear-free baby shampoo for washing hair during bath time, in a 200 ml bottle.",
    price: 10,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 12 — https://mohmdpharmacy.com/en/shop/407211-nunu-baby-shampoo-400ml-12209
  {
    barcode: "6281053210026",
    name: "Nunu Baby Shampoo, 400 ml",
    brand: "Nunu",
    category: "Baby Care",
    description:
      "Tear-free baby shampoo for washing hair during bath time, in a 400 ml bottle.",
    price: 15,
    countInStock: 6,
    taxCategory: "S",
  },
  // Row 13 — https://banafah.com/en/product/garnier-skinactive-micellar-cleansing-water-for-sensitive-skin-400-ml/
  {
    barcode: "3600541729711",
    name: "Garnier SkinActive Micellar Cleansing Water, 400 ml",
    brand: "Garnier",
    category: "BEAUTY",
    description:
      "Micellar water for removing face makeup and cleansing sensitive skin.",
    price: 32,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 14 — https://raghwa.store/products/%D8%AD%D9%84%D9%82-%D8%B7%D8%A8%D9%8A-%D9%83%D9%8A%D9%88-%D8%A8%D9%8A-%D8%A8%D9%8A-%D8%B0%D9%87%D8%A8%D9%8A-%D9%83%D8%B1%D9%8A%D8%B3%D8%AA%D8%A7%D9%84-%D9%85%D8%A7%D9%84%D9%8A%D8%B2%D9%8A
  {
    barcode: "9551001840061",
    name: "QPP Malaysian Piercing Earrings, Assorted Colors",
    brand: "QPP",
    category: "Personal Care",
    description: "Malaysian piercing earrings from QPP. The color may vary.",
    price: 6,
    countInStock: 72,
    taxCategory: "S",
  },
  // Row 15 — https://daralamirat.com.sa/en/closeup-fresh-mint-gel-toothpaste-25ml/p632741000
  {
    barcode: "6221155081612",
    name: "Closeup Deep Action Green Toothpaste, 25 ml",
    brand: "Closeup",
    category: "Oral Care",
    description:
      "The green Deep Action toothpaste from Closeup, in a compact 25 ml tube.",
    price: 4,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 16 — https://theoutlet.sa/en/product/close-up-toothpaste-red-deep-action-25-ml-2/
  {
    barcode: "6221155081629",
    name: "Closeup Deep Action Red Toothpaste, 25 ml",
    brand: "Closeup",
    category: "Oral Care",
    description:
      "The red Deep Action toothpaste from Closeup, in a compact 25 ml tube.",
    price: 4,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 17 — https://storeseco.com/en/product/8932
  {
    barcode: "8853976004440",
    name: "Yoko Yogurt Milk Bath Salt, 300 g",
    brand: "Yoko",
    category: "BEAUTY",
    description:
      "An exfoliating bath salt with milk and yogurt, in a 300 g pack.",
    price: 7,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 19 — https://www.adamonline.com/en/product/510550-yoko-spa-milk-salt-300g
  {
    barcode: "8853976000800",
    name: "Yoko Spa Milk Salt Body Scrub, 300 g",
    brand: "Yoko",
    category: "BEAUTY",
    description:
      "A milk salt scrub for exfoliating the body during bath or shower routines.",
    price: 7,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 20 — https://daralamirat.com.sa/en/papaya-spa-salt-from-yuko-300g/p733562981
  {
    barcode: "8853976004181",
    name: "Yoko Papaya Spa Salt Scrub, 300 g",
    brand: "Yoko",
    category: "BEAUTY",
    description: "Papaya bath salt for exfoliating the body, in a 300 g pack.",
    price: 7,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 21 — https://solarasa.com/en/lavov-wet-wipes%2C-small-packs%2C-8-packs/p407111190
  {
    barcode: "6939442610390",
    name: "Lavove Original Wet Wipes, 8 Small Packs",
    brand: "Lavove",
    category: "Personal Care",
    description:
      "Original wet wipes split into eight small packs for carrying separately.",
    price: 12,
    countInStock: 6,
    taxCategory: "S",
  },
  // Row 22 — https://madarcare.com/sensodyne-daily-sensitivity-protection-toothpaste-40-g-mdr-14163.html
  {
    barcode: "6805699956706",
    name: "Sensodyne Daily Protection Toothpaste, 40 g",
    brand: "Sensodyne",
    category: "Oral Care",
    description:
      "Daily-use toothpaste from Sensodyne’s sensitive-teeth range, in a 40 g tube.",
    price: 15,
    countInStock: 36,
    taxCategory: "S",
  },
  // Row 24 — https://nhdah.com/en/%D9%83%D9%8A%D9%86%D8%AA%D8%A7-%D9%88%D8%A7%D9%8A%D8%AA-%D9%83%D8%B1%D9%8A%D9%85-%D8%A7%D9%84%D8%AA%D9%81%D8%AA%D9%8A%D8%AD-%D9%88%D9%85%D8%B6%D8%A7%D8%AF-%D9%84%D9%84%D8%AA%D8%AC%D8%A7%D8%B9%D9%8A%D8%AF-%D9%88%D8%A7%D9%84%D8%B4%D9%8A%D8%AE%D9%88%D8%AE%D8%A9-%D8%A7%D9%84%D9%85%D8%BA%D8%B1%D8%A8%D9%8A-150-%D8%AC%D9%85/p932340230
  {
    barcode: "6947836004991",
    name: "Kenta White Moroccan Face Cream, 150 g",
    brand: "Kenta",
    category: "BEAUTY",
    description: "A face cream from the Kenta White Moroccan skincare range.",
    price: 32,
    countInStock: 3,
    taxCategory: "S",
    expiryDate: "2032-04-04",
  },
  // Row 25 — https://rozy.com.sa/products/%D9%86%D9%8A%D8%B1-%D9%85%D8%B2%D9%8A%D9%84-%D8%A7%D9%84%D8%B4%D8%B9%D8%B1-%D9%85%D8%B9%D8%A7-%D9%83%D8%B1%D9%8A%D9%85-%D9%85%D8%B1%D8%B7%D8%A8-%D9%84%D9%84%D8%AC%D8%B3%D9%85-%D9%88%D8%A7%D9%84%D8%B3%D8%A7%D9%82%D8%A7%D9%86-%D8%A8%D9%85%D8%B3%D8%AA%D8%AE%D9%84%D8%B5-%D8%A7%D9%84%D9%86%D9%8A%D8%B1%D9%88%D9%84%D9%8A-%D8%A7%D9%84%D8%B7%D8%A8%D9%8A%D8%B9%D9%8A
  {
    barcode: "5010724506547",
    name: "Nair Rich Moisture Hair Removal Cream, 110 g",
    brand: "Nair",
    category: "Personal Care",
    description:
      "A moisturizing hair removal cream for the body and legs, in a 110 g tube.",
    price: 21,
    countInStock: 12,
    taxCategory: "S",
    expiryDate: "2028-10-10",
  },
  // Row 26 — https://bigmark.sa/ar/3574661724935-johnson-wipes-makeup-remover-normal-skin-25-wipes
  {
    barcode: "3574661724935",
    name: "Johnson’s Micellar Makeup Remover Wipes, 25 Pack",
    brand: "Johnson’s",
    category: "BEAUTY",
    description:
      "Micellar facial cleansing wipes for normal skin, in the pink 25-wipe pack.",
    price: 23,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 27 — https://alnaseem.sa/%D8%A7%D9%88%D9%81%D9%8A%D8%B3-%D8%BA%D8%B1%D8%A7%D8%A1-%D8%A7%D8%B8%D8%A7%D9%81%D8%B1-%D8%A8%D8%A7%D9%84%D9%81%D8%B1%D8%B4%D8%A7%D8%A9
  {
    barcode: "8808335104590",
    name: "Office Brush-On Nail Glue",
    brand: "Office",
    category: "BEAUTY",
    description:
      "Clear glue for attaching artificial nails, with a brush applicator.",
    price: 15,
    countInStock: 6,
    taxCategory: "S",
  },
  // Row 28 — https://banulifestyle.com/en/lakme-red-hair-color-collage-090-60ml/p577192664
  {
    barcode: "8429421209014",
    name: "Lakmé Collage Red Hair Color 0/90, 60 ml",
    brand: "Lakmé",
    category: "Hair Care",
    description:
      "Red mix-tone coloring cream from the Lakmé Collage range, in shade 0/90.",
    price: 24,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 29 — https://daralamirat.com.sa/en/fashion-care---lens-solution-120-ml/p1400922945
  {
    barcode: "8905702001206",
    name: "Fashion Care Contact Lens Solution, 120 ml",
    brand: "Fashion Care",
    category: "Health Care",
    description: "Contact lens care solution in a 120 ml bottle.",
    price: 29.9,
    countInStock: 6,
    taxCategory: "Z",
  },
  // Row 30 — https://donella.sa/en/lady-speed-stick-teen-spirit-strawberry-deodorant---65g/p31799424
  {
    barcode: "022200961516",
    name: "Lady Speed Stick Teen Spirit Strawberry Deodorant, 65 g",
    brand: "Lady Speed Stick",
    category: "Personal Care",
    description:
      "A strawberry-scented solid deodorant from the Teen Spirit range.",
    price: 24,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 31 — https://zienapharmacy.com/en/lady-speed-stick-deodorant-65-g/p1070850509
  {
    barcode: "022200962681",
    name: "Lady Speed Stick Fresh Fusion Deodorant Gel, 65 g",
    brand: "Lady Speed Stick",
    category: "Personal Care",
    description:
      "A Fresh Fusion gel deodorant and antiperspirant in a 65 g stick.",
    price: 24,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 32 — https://rozy.com.sa/products/%D9%85%D8%A7%D9%85-%D9%85%D8%B2%D9%8A%D9%84-%D8%B9%D8%B1%D9%82-%D8%AE%D8%A7%D9%84%D9%8A-%D9%85%D9%86-%D8%A7%D9%84%D8%B9%D8%B7%D8%B1-75%D9%85%D9%84
  {
    barcode: "4013162034123",
    name: "MUM Unperfumed Roll-On Deodorant, 75 ml",
    brand: "MUM",
    category: "Personal Care",
    description: "An unperfumed roll-on deodorant in a 75 ml bottle.",
    price: 19.95,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 33 — https://asrar-co.com/en/mum-roll-on-deodorant-for-sensitive-skin-with-aloe-vera-and-jojoba-75ml/p981572620
  {
    barcode: "4013162034215",
    name: "MUM Sensitive Aloe Vera and Jojoba Roll-On, 75 ml",
    brand: "MUM",
    category: "Personal Care",
    description:
      "A roll-on deodorant with aloe vera and jojoba from the MUM Sensitive range.",
    price: 19.95,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 34 — https://mohmdpharmacy.com/shop/406637-%D9%85%D8%A7%D9%85-%D9%85%D8%B2%D9%8A%D9%84-%D8%A7%D9%84%D8%B9%D8%B1%D9%82-%D8%B1%D9%88%D9%84-%D8%A7%D9%88%D9%86-%D8%A8%D8%A7%D9%84%D9%8A%D8%A7%D8%B3%D9%85%D9%8A%D9%86-75-%D9%85%D9%84-15675
  {
    barcode: "4013162034390",
    name: "MUM Jasmine Roll-On Deodorant, 75 ml",
    brand: "MUM",
    category: "Personal Care",
    description: "A jasmine-scented roll-on deodorant in a 75 ml bottle.",
    price: 19.95,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 35 — https://rozy.com.sa/products/%D9%85%D8%A7%D9%85-%D9%85%D8%B2%D9%8A%D9%84-%D8%B9%D8%B1%D9%82-%D8%A7%D9%86%D8%AA%D8%B9%D8%A7%D8%B4-%D8%A7%D9%84%D9%85%D8%AD%D9%8A%D8%B7-75%D9%85%D9%84
  {
    barcode: "4013162034246",
    name: "MUM Ocean Fresh Roll-On Deodorant, 75 ml",
    brand: "MUM",
    category: "Personal Care",
    description: "An Ocean Fresh scented roll-on deodorant in a 75 ml bottle.",
    price: 19.95,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 36 — https://asrar-co.com/en/kenta-white-moroccan-nose-patch-5-strips/p1658644443
  {
    barcode: "6930469063862",
    name: "Kenta White Moroccan Nose Strips, 5 Pack",
    brand: "Kenta",
    category: "BEAUTY",
    description:
      "Nose strips from Kenta’s White Moroccan range. Contains five strips.",
    price: 15,
    countInStock: 9,
    taxCategory: "S",
  },
  // Row 37 — https://adwatrading.sa/product/fit-cream-hair-removal-for-sensitive-skin-100-g/
  {
    barcode: "5000146980353",
    name: "Veet Sensitive Skin Hair Removal Cream, 100 g",
    brand: "Veet",
    category: "Personal Care",
    description: "A depilatory cream for sensitive skin on the body and legs.",
    price: 21,
    countInStock: 12,
    taxCategory: "S",
    expiryDate: "2028-10-10",
  },
  // Row 38 — https://rawatalwatad.com/products/%D8%A8%D9%88%D9%84%D9%8A-%D8%AC%D8%B1%D9%8A%D8%A8-%D8%AE%D9%8A%D8%B7-%D8%AA%D9%86%D8%B8%D9%8A%D9%81-%D8%A7%D9%84%D8%A3%D8%B3%D9%86%D8%A7%D9%86-%D8%A8%D8%A7%D9%84%D9%86%D8%B9%D9%86%D8%A7%D8%B9-50-%D9%85%D8%AA%D8%B1
  {
    barcode: "6927236618882",
    name: "PolyGrip Mint Dental Floss, 50 m",
    brand: "PolyGrip",
    category: "Oral Care",
    description:
      "Mint-flavored dental floss in a dispenser with 50 m of floss.",
    price: 12,
    countInStock: 12,
    taxCategory: "Z",
  },
  // Row 39 — https://zahnqueen.de/shop/Oral-B-Essential-Floss-ungewachst-neutral-50m
  {
    barcode: "5010622005012",
    name: "Oral-B Essential Unwaxed Dental Floss, 50 m",
    brand: "Oral-B",
    category: "Oral Care",
    description:
      "Unwaxed dental floss from the Oral-B Essential range, supplied in a 50 m dispenser.",
    price: 16,
    countInStock: 12,
    taxCategory: "Z",
  },
  // Row 40 — https://ibrand.com.sa/en/palmers-hair-cream-100-g-preparation-growth/p1406244534
  {
    barcode: "010181024009",
    name: "Palmer’s Hair Success Gro Treatment, 100 g",
    brand: "Palmer’s",
    category: "Hair Care",
    description:
      "A hair dressing cream from Palmer’s Hair Success range, in a 100 g jar.",
    price: 45,
    countInStock: 3,
    taxCategory: "S",
    expiryDate: "2029-04-04",
  },
  // Row 41 — https://rozy.com.sa/products/%D8%A8%D8%A7%D9%84%D9%85%D8%B1%D8%B2-%D9%83%D8%B1%D9%8A%D9%85-%D8%AC%D8%B1%D9%88-%D8%A8%D8%B2%D9%8A%D8%AA-%D8%AC%D9%88%D8%B2-%D8%A7%D9%84%D9%87%D9%86%D8%AF-%D9%84%D8%AA%D8%B1%D8%B7%D9%8A%D8%A8-%D8%A7%D9%84%D8%B4%D8%B9%D8%B1-150%D8%AC%D9%85
  {
    barcode: "010181023002",
    name: "Palmer’s Coconut Oil Moisture Gro Hair Cream, 150 g",
    brand: "Palmer’s",
    category: "Hair Care",
    description:
      "A coconut oil hair conditioning cream for dry hair, in a 150 g jar.",
    price: 32,
    countInStock: 3,
    taxCategory: "S",
    expiryDate: "2029-07-07",
  },
  // Row 42 — https://alanaqhahcity.com/gyPvNrW
  {
    barcode: "8808335707685",
    name: "Ardell LashGrip Clear Eyelash Adhesive",
    brand: "Ardell",
    category: "BEAUTY",
    description: "Clear lash adhesive from the Ardell LashGrip range.",
    price: 23,
    countInStock: 6,
    taxCategory: "S",
  },
  // Row 43 — https://shop-charisma.com/index.php?product_id=7890&route=product%2Fproduct
  {
    barcode: "6287002980484",
    name: "Sun Care Clove Oil, 15 ml",
    brand: "Sun Care",
    category: "Personal Care",
    description: "Bottled Sun Care clove oil in a 15 ml pack.",
    price: 13,
    countInStock: 6,
    taxCategory: "Z",
  },
  // Row 44 — https://ibrand.com.sa/en/malaysia-setting-hair-giovanni-250-ml/p992110533
  {
    barcode: "8692641048491",
    name: "Malizia Giovanni Extra Strong Hairspray, 250 ml",
    brand: "Malizia",
    category: "Hair Care",
    description: "An extra-strong hold styling spray in a 250 ml can.",
    price: 29.9,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 46 — https://eitara.com/ar/%D8%AA%D8%A7%D9%8A%D8%AC%D8%B1--%D8%A8%D8%A7%D9%85--%D8%A7%D9%84%D8%A3%D8%AD%D9%85%D8%B1---%D8%A7%D8%AA%D8%B4--%D8%A7%D8%B1--19--%D8%AC%D8%B1%D8%A7%D9%85/p1339476137
  {
    barcode: "8888650404506",
    name: "Tiger Balm Red Ointment, 19 g",
    brand: "Tiger Balm",
    category: "Health Care",
    description: "Red Tiger Balm topical ointment in a 19 g jar.",
    price: 10,
    countInStock: 12,
    taxCategory: "Z",
  },
  // Row 47 — https://asrar-co.com/en/nouveta-capsicum-perforated-plaster-turkish/p1083900057
  {
    barcode: "8682132502311",
    name: "Nouveta Capsicum Plaster, 12 × 18 cm",
    brand: "Nouveta",
    category: "Health Care",
    description: "A perforated capsicum plaster measuring 12 × 18 cm.",
    price: 5,
    countInStock: 50,
    taxCategory: "Z",
  },
  // Row 48 — https://asrar-co.com/en/dr-tiger-strong-18-hour-pain-relieving-patch/p1934721118
  {
    barcode: "6974159743443",
    name: "Dr. Tiger Strong Patch",
    brand: "Dr. Tiger",
    category: "Health Care",
    description: "A topical patch from the Dr. Tiger Strong range.",
    price: 5,
    countInStock: 50,
    taxCategory: "Z",
  },
  // Row 49 — https://dreamalsharq.com/en/peck-comb-with-long-metal-teeth-to-remove-lice-and-nits/p240284522
  {
    barcode: "6286120000517",
    name: "Becmed Metal Lice Comb",
    brand: "Becmed",
    category: "Personal Care",
    description:
      "A fine-tooth metal comb designed for combing lice and nits from hair.",
    price: 14,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 50 — https://drahmedelezaby.com/product/energy-restructuring-serum-with-collagen-60-ml/
  {
    barcode: "5285003149795",
    name: "Energy Cosmetics Collagen Hair Serum, 60 ml",
    brand: "Energy Cosmetics",
    category: "Hair Care",
    description:
      "A leave-in hair serum from the Energy Cosmetics collagen range, in a 60 ml bottle.",
    price: 34,
    countInStock: 2,
    taxCategory: "S",
  },
  // Row 51 — https://www.almasrypharmacy.com/default/energy-keratin-serum-for-treated-hair-clear-60-ml.html
  {
    barcode: "5285003149788",
    name: "Energy Cosmetics Keratin Hair Serum, 60 ml",
    brand: "Energy Cosmetics",
    category: "Hair Care",
    description: "A keratin hair serum in a 60 ml bottle.",
    price: 34,
    countInStock: 2,
    taxCategory: "S",
  },
  // Row 52 — https://almasrypharmacy.com/default/energy-argan-oil-serum-60-ml.html
  {
    barcode: "5285003149931",
    name: "Energy Cosmetics Argan Oil Hair Serum, 60 ml",
    brand: "Energy Cosmetics",
    category: "Hair Care",
    description:
      "An argan oil hair serum from Energy Cosmetics, in a 60 ml bottle.",
    price: 34,
    countInStock: 2,
    taxCategory: "S",
  },
  // Row 53 — https://ibrand.com.sa/ar/venus-simply-razor-4-plus-1/p2102945269
  {
    barcode: "7702018069255",
    name: "Gillette Simply Venus 3 Disposable Razors, 4 + 1 Pack",
    brand: "Gillette",
    category: "Personal Care",
    description:
      "Five Simply Venus disposable razors, each with a three-blade head.",
    price: 19,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 54 — https://aldawasa.com/en/dettol-original-hand-wash-200ml-bottle-2/p664743122
  {
    barcode: "6295120040607",
    name: "Dettol Original Hand Wash, 2 × 200 ml",
    brand: "Dettol",
    category: "Personal Care",
    description:
      "A twin pack of Dettol Original liquid hand wash, with two 200 ml pump bottles.",
    price: 23,
    countInStock: 6,
    taxCategory: "S",
  },
  // Row 55 — https://shop-charisma.com/en/body-and-skin-care/body-creams-and-moisturizers/jergens-age-defying-400-ml
  {
    barcode: "019100208445",
    name: "Jergens Age Defying Body Lotion, 400 ml",
    brand: "Jergens",
    category: "BEAUTY",
    description:
      "A body moisturizer from the Jergens Age Defying range, in a 400 ml bottle.",
    price: 27,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 56 — https://almujtamapharmacy.com/en/hot-water-bag-cloth
  {
    barcode: "06975486453784",
    name: "Kinmed Hot Water Bottle with Fabric Cover",
    brand: "Kinmed",
    category: "Health Care",
    description:
      "A refillable Kinmed hot water bottle supplied with a removable fabric cover.",
    price: 24,
    countInStock: 2,
    taxCategory: "Z",
  },
  // Row 57 — https://www.elryan.com/ar/hair-remover-cream-lemon-flower-120-g-1327282.html
  {
    barcode: "8901103016047",
    name: "Fem Lemon Hair Removal Cream, 120 g",
    brand: "Fem",
    category: "Personal Care",
    description: "Lemon hair removal cream for oily skin, in a 120 g pack.",
    price: 14,
    countInStock: 24,
    taxCategory: "S",
  },
  // Row 59 — https://aljafenpharmacy.com/en/products/gillette-blue3-comfort-disposable-razor-1-piece
  {
    barcode: "7702018494149",
    name: "Gillette Blue3 Comfort Disposable Razor, 1 Pack",
    brand: "Gillette",
    category: "Personal Care",
    description:
      "A single disposable Gillette Blue3 Comfort razor with a three-blade head.",
    price: 5,
    countInStock: 30,
    taxCategory: "S",
  },
  // Row 60 — https://donella.sa/en/vaseline-original-healing-jelly-50ml/p747879256
  {
    barcode: "6281006408647",
    name: "Vaseline Original Petroleum Jelly, 50 ml",
    brand: "Vaseline",
    category: "BEAUTY",
    description: "Original Vaseline petroleum jelly in a compact 50 ml jar.",
    price: 8,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 61 — https://www.target.com/p/-/A-80130756
  {
    barcode: "303160260407",
    name: "PanOxyl PM Overnight Spot Patches, 40 Pack",
    brand: "PanOxyl",
    category: "BEAUTY",
    description:
      "Clear hydrocolloid spot patches designed for overnight wear. Contains 40 patches.",
    price: 68,
    countInStock: 2,
    taxCategory: "S",
  },
  // Row 62 — https://ibrand.com.sa/ar/louis-widmer-deodorant-roll-on-antiperspirant-non-scented-50-ml/p593392822
  {
    barcode: "7611480006623",
    name: "Louis Widmer Unscented Roll-On Deodorant, 50 ml",
    brand: "Louis Widmer",
    category: "Personal Care",
    description:
      "An unscented roll-on deodorant from Louis Widmer, in a 50 ml bottle.",
    price: 84.95,
    countInStock: 2,
    taxCategory: "S",
  },
  // Row 63 — https://asrar-co.com/en/sora-amore-fire-red-hair-color-spray-150ml/p1528592423
  {
    barcode: "8699009429206",
    name: "Sora Amore Fire Red Hair Color Spray, 150 ml",
    brand: "Sora Amore",
    category: "Hair Care",
    description:
      "A temporary hair color spray in the Fire Red shade, supplied in a 150 ml can.",
    price: 14,
    countInStock: 1,
    taxCategory: "S",
  },
  // Row 64 — https://daralamirat.com.sa/en/vaseline-intensive-care-lavender-dream-body-gel-oil-200ml/p1946820666
  {
    barcode: "8886304602018",
    name: "Vaseline Intensive Care Lavender Body Gel Oil, 200 ml",
    brand: "Vaseline",
    category: "BEAUTY",
    description:
      "A lavender-scented body gel oil from the Vaseline Intensive Care range.",
    price: 46,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 65 — https://vanilla.sa/en/vaseline-intensive-care-cocoa-radiant-body-oil/p1295100629
  {
    barcode: "305210287303",
    name: "Vaseline Intensive Care Cocoa Radiant Body Gel Oil, 200 ml",
    brand: "Vaseline",
    category: "BEAUTY",
    description:
      "A cocoa butter body gel oil from the Vaseline Intensive Care range.",
    price: 46,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 66 — https://adamonline.com/en/product/509126-signal-tp-cavity-fighter-25ml
  {
    barcode: "6221048407772",
    name: "Signal Cavity Fighter Toothpaste, 25 ml",
    brand: "Signal",
    category: "Oral Care",
    description: "Signal Cavity Fighter toothpaste in a compact 25 ml tube.",
    price: 3.5,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 67 — https://daralamirat.com.sa/en/Wila-Newouf-Hair-Sprays-Fixed---Very-Strong---250-ml/p1088567110
  {
    barcode: "4056800759316",
    name: "Wella New Wave Ultra Strong Hairspray, 250 ml",
    brand: "Wella",
    category: "Hair Care",
    description: "A New Wave styling hairspray with ultra-strong hold.",
    price: 37,
    countInStock: 2,
    taxCategory: "S",
  },
  // Row 68 — https://aldawasa.com/en/wella-new-wave-volume-hair-spray-250-ml/p1602152070
  {
    barcode: "4056800759255",
    name: "Wella New Wave Volumizing Hairspray, 250 ml",
    brand: "Wella",
    category: "Hair Care",
    description: "A volumizing styling hairspray from Wella’s New Wave range.",
    price: 37,
    countInStock: 2,
    taxCategory: "S",
  },
  // Row 69 — https://trichup.com/trichup-frizz-control-hair-serum/
  {
    barcode: "8904023010584",
    name: "Trichup Anti-Frizz Hair Serum, 60 ml",
    brand: "Trichup",
    category: "Hair Care",
    description:
      "A leave-in styling serum for frizzy and unruly hair, in a 60 ml bottle.",
    price: 35,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 70 — https://trichup.com/trichup-thermal-protection-hair-serum/
  {
    barcode: "8904023010577",
    name: "Trichup Thermal Protection Hair Serum, 60 ml",
    brand: "Trichup",
    category: "Hair Care",
    description:
      "A styling serum intended for use before heat styling, in a 60 ml bottle.",
    price: 35,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 71 — https://saadabeauty.sa/%D8%B4%D8%A7%D9%85%D8%A8%D9%88-%D8%B5%D8%A8%D8%BA%D8%A9-%D8%A8%D9%86%D9%8A-%D8%BA%D8%A7%D9%85%D9%82-%D8%AE%D8%A7%D9%84%D9%8A-%D9%85%D9%86-%D8%A7%D9%84%D8%A7%D9%85%D9%88%D9%86%D9%8A%D8%A7-%D9%85%D8%B3%D8%AA%D8%AE%D9%84%D8%B5-%D9%85%D9%86-%D8%A7%D9%84%D8%AA%D9%81%D8%A7%D8%AD-%D8%A7%D9%84%D8%A7%D8%AE%D8%B6%D8%B1-240-%D9%85%D9%84%D9%8A/p1588414047
  {
    barcode: "6932511237139",
    name: "Saada Beauty Apple Hair Color Shampoo, Dark Brown, 240 ml",
    brand: "Saada Beauty",
    category: "Hair Care",
    description:
      "A dark brown color shampoo made with green apple extract, in a 240 ml pack.",
    price: 29,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 72 — https://asrar-co.com/en/fal-cream-hair-dye-natural-black-golden-apple-2-60-ml/p296466977
  {
    barcode: "6979219420494",
    name: "Golden Apple Natural Black Hair Color Cream, 2 × 60 ml",
    brand: "Golden Apple",
    category: "Hair Care",
    description:
      "Natural black Golden Apple coloring cream in a twin pack of 60 ml tubes.",
    price: 22,
    countInStock: 3,
    taxCategory: "S",
    expiryDate: "2030-01-01",
  },
  // Row 73 — https://theoutlet.sa/en/product/vicks-lozenge-lemon-menthol-sugar-free-40-g/
  {
    barcode: "5000174726046",
    name: "Vicks Lemon Menthol Lozenges, 40 g",
    brand: "Vicks",
    category: "Health Care",
    description: "Lemon and menthol flavored lozenges, in a 40 g pack.",
    price: 10,
    countInStock: 20,
    taxCategory: "S",
  },
  // Row 74 — https://asrar-co.com/en/saada-beauty-soft-ross-caring-lip-balm-4-8-gm/p280684042
  {
    barcode: "6955050924766",
    name: "Saada Beauty Soft Rose Lip Balm, 4.8 g",
    brand: "Saada Beauty",
    category: "BEAUTY",
    description: "A rose-scented lip balm from Saada Beauty in a 4.8 g stick.",
    price: 12,
    countInStock: 24,
    taxCategory: "S",
  },
  // Row 77 — https://asrar-co.com/en/oral-b-pro-flex-medium-soft-toothbrush-multi-color/p1325152138
  {
    barcode: "3014260007300",
    name: "Oral-B Pro-Expert Pro-Flex Medium Toothbrush",
    brand: "Oral-B",
    category: "Oral Care",
    description:
      "A manual medium toothbrush with a flexible Pro-Flex brush head.",
    price: 13,
    countInStock: 12,
    taxCategory: "Z",
  },
  // Row 78 — https://asrar-co.com/en/craess-kids-toothbrush-with-toy-multiple-colors-games/p957720594
  {
    barcode: "6976635041920",
    name: "Craess Children’s Toothbrush with Toy",
    brand: "Craess",
    category: "Oral Care",
    description:
      "A children’s toothbrush packaged with a toy. Color and toy may vary.",
    price: 12,
    countInStock: 36,
    taxCategory: "Z",
  },
  // Row 79 — https://draljamal.com/YgRGObo
  {
    barcode: "6111264740183",
    name: "Etlalah Moroccan Bath Glove",
    brand: "Etlalah",
    category: "Personal Care",
    description: "A textured Moroccan-style bath glove for body exfoliation.",
    price: 8,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 81 — https://www.med24.no/personlig-pleie/deodoranter/vichy-48hr-mineral-deo-roll-on-50-ml
  {
    barcode: "3337875553278",
    name: "Vichy 48H Mineral Roll-On Deodorant, 50 ml",
    brand: "Vichy",
    category: "Personal Care",
    description:
      "A roll-on deodorant from the Vichy Mineral 48H range, in a 50 ml bottle.",
    price: 75,
    countInStock: 2,
    taxCategory: "S",
  },
  // Row 82 — https://rala.sa/ar/BralrxB
  {
    barcode: "3337871320362",
    name: "Vichy Homme 72H Roll-On Deodorant, 50 ml",
    brand: "Vichy",
    category: "Personal Care",
    description: "A men’s roll-on deodorant from the Vichy Homme 72H range.",
    price: 75,
    countInStock: 2,
    taxCategory: "S",
  },
  // Row 83 — https://banafah.com/en/product/vichy-48-hour-roll-on-deodorant-for-heavy-sweating-50-ml/
  {
    barcode: "3337871324599",
    name: "Vichy 48H Roll-On Antiperspirant, 50 ml",
    brand: "Vichy",
    category: "Personal Care",
    description:
      "A roll-on antiperspirant from Vichy’s 48-hour range for heavy perspiration.",
    price: 79,
    countInStock: 2,
    taxCategory: "S",
  },
  // Row 84 — https://www.dolce.pl/vichy/anti-perspirant/143645.php5
  {
    barcode: "3337871322595",
    name: "Vichy 24H Dry Touch Roll-On Deodorant, 50 ml",
    brand: "Vichy",
    category: "Personal Care",
    description:
      "An aluminum-free Dry Touch deodorant in a 50 ml roll-on bottle.",
    price: 75,
    countInStock: 2,
    taxCategory: "S",
  },
  // Row 85 — https://ibrand.com.sa/en/gillette-shaving-blue-to-plus-5-pack/p1033313686
  {
    barcode: "3014260283254",
    name: "Gillette Blue II Plus Disposable Razors, 5 Pack",
    brand: "Gillette",
    category: "Personal Care",
    description:
      "A five-pack of Gillette Blue II Plus twin-blade disposable razors.",
    price: 14,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 87 — https://sidalih.com/products/colgate-baby-tooth-pastes-natural-fruits-2-0-years-40-ml
  {
    barcode: "6920354812859",
    name: "Colgate Strawberry Toothpaste, Ages 0–2",
    brand: "Colgate",
    category: "Oral Care",
    description:
      "Strawberry-flavored toothpaste from Colgate’s early-years children’s range.",
    price: 8,
    countInStock: 6,
    taxCategory: "S",
  },
  // Row 88 — https://halfbeauty.com/products/colgate-kids-toothpaste-bubble-fruit-2-5-years-50ml-2866
  {
    barcode: "6920354812866",
    name: "Colgate Fruit Toothpaste, Ages 2–5, 50 ml",
    brand: "Colgate",
    category: "Oral Care",
    description:
      "Fruit-flavored children’s toothpaste for ages 2 to 5, in a 50 ml tube.",
    price: 12,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 89 — https://vaneersa.com/en/%D9%86%D9%8A%D9%83%D9%84%D9%88%D8%AF%D9%8A%D9%88%D9%86-%D9%85%D8%B9%D8%AC%D9%88%D9%86-%D8%A7%D8%B3%D9%86%D8%A7%D9%86-%D8%A7%D8%B7%D9%81%D8%A7%D9%84-%D8%A8%D8%A7%D9%88-%D8%A8%D8%AA%D8%B1%D9%88%D9%84-75%D9%85%D9%84/p1388358499
  {
    barcode: "6224011122375",
    name: "Fablab PAW Patrol Children’s Tooth Gel, 75 ml",
    brand: "Fablab",
    category: "Oral Care",
    description:
      "A children’s tooth gel in a 75 ml tube with Nickelodeon PAW Patrol packaging.",
    price: 18,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 90 — https://asrar-co.com/ar/lakme-collage-clear-hair-dye-mix-tone-blue-070/p675785708
  {
    barcode: "8429421207010",
    name: "Lakmé Collage Blue Hair Color 0/70, 60 ml",
    brand: "Lakmé",
    category: "Hair Care",
    description:
      "Blue mix-tone coloring cream from the Lakmé Collage range, in shade 0/70.",
    price: 24,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 91 — https://elshehabypharmacy.com/ar/products/h67sl7Q50NNvAdN0pZmL/
  {
    barcode: "7702018840786",
    name: "Gillette Blue II Plus Disposable Razor, 1 Pack",
    brand: "Gillette",
    category: "Personal Care",
    description:
      "One Gillette Blue II Plus disposable razor with a twin-blade head.",
    price: 2.5,
    countInStock: 96,
    taxCategory: "S",
  },
  // Row 92 — https://kamael.sa/ar/dabr-amla-zyt-alshar-240ml/p322274327
  {
    barcode: "5022496102001",
    name: "Dabur Amla Original Hair Oil, 240 ml",
    brand: "Dabur",
    category: "Hair Care",
    description: "Original Dabur Amla hair oil in a 240 ml bottle.",
    price: 14,
    countInStock: 6,
    taxCategory: "S",
  },
  // Row 93 — https://daralamirat.com.sa/en/dabur-amla-jasmine-hair-oil-200-ml/p504245538
  {
    barcode: "5022496112000",
    name: "Dabur Amla Jasmine Hair Oil, 200 ml",
    brand: "Dabur",
    category: "Hair Care",
    description:
      "Jasmine-scented hair oil from the Dabur Amla range, in a 200 ml bottle.",
    price: 16.1,
    countInStock: 6,
    taxCategory: "S",
  },
  // Row 94 — https://theoutlet.sa/en/product/dabur-amla-soft-shine-hair-oil-100ml/
  {
    barcode: "5022496105002",
    name: "Dabur Amla Hair Oil, 100 ml",
    brand: "Dabur",
    category: "Hair Care",
    description: "Dabur Amla hair oil in a 100 ml bottle.",
    price: 10,
    countInStock: 6,
    taxCategory: "S",
  },
  // Row 96 — https://ibrand.com.sa/en/pigeon-feeding-bottle-plastic-handle-240-ml-free-bpa/p637467749
  {
    barcode: "4902508260084",
    name: "Pigeon Feeding Bottle with Handle, 240 ml",
    brand: "Pigeon",
    category: "Baby Care",
    description:
      "A 240 ml Pigeon feeding bottle with a grip handle and protective cap.",
    price: 42,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 97 — https://ibrand.com.sa/ar/%D8%A8%D9%8A%D8%AC%D9%88%D9%86-%D8%B1%D8%B6%D8%A7%D8%B9%D8%A9-%D8%A8%D9%84%D8%A7%D8%B3%D8%AA%D9%8A%D9%83-120-%D9%85%D9%84-%D8%AE%D8%A7%D9%84%D9%8A%D8%A9-%D9%85%D9%86-bpa/p1430962606
  {
    barcode: "4902508260121",
    name: "Pigeon Plastic Feeding Bottle, 120 ml",
    brand: "Pigeon",
    category: "Baby Care",
    description: "A plastic Pigeon feeding bottle with a 120 ml capacity.",
    price: 32,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 98 — https://mohmdpharmacy.com/en/shop/408073-pigeon-slim-neck-feeding-bottle-240ml-12167
  {
    barcode: "4902508260077",
    name: "Pigeon Slim-Neck Feeding Bottle without Handle, 240 ml",
    brand: "Pigeon",
    category: "Baby Care",
    description:
      "A 240 ml Pigeon feeding bottle with a slim neck and a handle-free design.",
    price: 34,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 99 — https://mohmdpharmacy.com/en/shop/400621-avent-anti-colic-3m-feeding-bottle-330ml-scf816-61-12234
  {
    barcode: "8710103868743",
    name: "Philips Avent Anti-Colic Feeding Bottle, 330 ml",
    brand: "Philips Avent",
    category: "Baby Care",
    description:
      "A 330 ml anti-colic feeding bottle from Philips Avent, model SCF816/61.",
    price: 63,
    countInStock: 1,
    taxCategory: "S",
  },
  // Row 100 — https://www.albebek.com/philips-avent-scy90601-natural-response-dogal-tepkili-pp-biberon-330ml-3-ay-cam-degildir-8212
  {
    barcode: "8720689011945",
    name: "Philips Avent Natural Response Feeding Bottle, 330 ml",
    brand: "Philips Avent",
    category: "Baby Care",
    description:
      "A 330 ml polypropylene Natural Response feeding bottle, model SCY906/01.",
    price: 79,
    countInStock: 1,
    taxCategory: "S",
  },
  // Row 102 — https://mahally.com/ar/products/909644192/856493421/
  {
    barcode: "6287020822629",
    name: "Sundus Rosemary Oil, 100 ml",
    brand: "Sundus",
    category: "BEAUTY",
    description: "Rosemary oil from Sundus in a 100 ml bottle.",
    price: 17,
    countInStock: 1,
    taxCategory: "S",
  },
  // Row 103 — https://banulifestyle.com/en/palmers-coconut-oil-vitamin-e-lip-balm-4g/p851023294
  {
    barcode: "010181032226",
    name: "Palmer’s Coconut Oil Lip Balm, 4 g",
    brand: "Palmer’s",
    category: "BEAUTY",
    description: "A coconut oil lip balm in a compact twist-up stick.",
    price: 15,
    countInStock: 6,
    taxCategory: "S",
  },
  // Row 104 — https://aldawasa.com/en/durex-realfeel-condom-3/p1682761886
  {
    barcode: "6295120030998",
    name: "Durex Real Feel Condoms, 3 Pack",
    brand: "Durex",
    category: "Personal Care",
    description: "A pack of three Durex Real Feel condoms.",
    price: 10,
    countInStock: 6,
    taxCategory: "Z",
  },
  // Row 105 — https://asrar-co.com/en/masculan-ribbed-and-dotted-condoms-3-pack/p1871515025
  {
    barcode: "4019042700829",
    name: "Masculan Dotted and Ribbed Condoms, 3 Pack",
    brand: "Masculan",
    category: "Personal Care",
    description:
      "A pack of three textured Masculan condoms with dots and ribs.",
    price: 10,
    countInStock: 6,
    taxCategory: "Z",
  },
  // Row 106 — https://www.adamonline.com/en/product/220483-enjoy-condom-warm-challenger-3pcs
  {
    barcode: "6934439718639",
    name: "Enjoy Warm Challenger Condoms, 3 Pack",
    brand: "Enjoy",
    category: "Personal Care",
    description: "A pack of three Enjoy Warm Challenger condoms.",
    price: 9,
    countInStock: 6,
    taxCategory: "Z",
  },
  // Row 107 — https://mazaya-herbs.com/rROxbEl
  {
    barcode: "5280270052052",
    name: "Morvon Turmeric Soap, 125 g",
    brand: "Morvon",
    category: "BEAUTY",
    description: "A turmeric cleansing soap bar in a 125 g pack.",
    price: 12,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 108 — https://dawi.sa/ar/product/gillette-blue-2-for-women-5-2-razors-pink/
  {
    barcode: "8700216426152",
    name: "Gillette Blue II Plus Pink Disposable Razors, 5 + 2 Pack",
    brand: "Gillette",
    category: "Personal Care",
    description:
      "Seven pink Gillette Blue II Plus disposable razors with twin-blade heads.",
    price: 17,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 109 — https://asrar-co.com/en/careline-women-s-razor-3-blades-4-2-pieces/p588566377
  {
    barcode: "6970210066704",
    name: "Careline Women’s Disposable Razors, 4 + 2 Pack",
    brand: "Careline",
    category: "Personal Care",
    description: "Six pink Careline disposable razors with three-blade heads.",
    price: 13,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 110 — https://theoutlet.sa/en/product/bigen-speedy-hair-color-for-men-natural-black-881/
  {
    barcode: "4987205000126",
    name: "Bigen Men’s Speedy Hair Color 881 Natural Black",
    brand: "Bigen",
    category: "Hair Care",
    description:
      "Natural Black shade 881 hair and beard color from Bigen’s men’s range.",
    price: 38,
    countInStock: 6,
    taxCategory: "S",
  },
  // Row 111 — https://asrar-co.com/en/rolana-baby-wipes-with-pure-water-100-wipes/p2127654913
  {
    barcode: "8683161670743",
    name: "Rolana Pure Water Baby Wipes, 100 Pack",
    brand: "Rolana",
    category: "Baby Care",
    description: "Rolana Pure Water baby wipes in a resealable 100-wipe pack.",
    price: 12,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 112 — https://mohmdpharmacy.com/en/shop/405230-kelly-pearl-cream-15g-14545
  {
    barcode: "8994324300705",
    name: "Kelly Pearl Cream, 15 g",
    brand: "Kelly",
    category: "BEAUTY",
    description: "A Kelly Pearl face cream in a 15 g jar.",
    price: 7,
    countInStock: 12,
    taxCategory: "S",
    expiryDate: "2028-11-10",
  },
  // Row 113 — https://ibrand.com.sa/en/astera-kids-apple-age-6-plus-50-ml/p940206681
  {
    barcode: "3800013514382",
    name: "Astera Apple Children’s Toothpaste, Ages 6+, 50 ml",
    brand: "Astera",
    category: "Oral Care",
    description: "Apple-flavored children’s toothpaste in a 50 ml tube.",
    price: 14,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 114 — https://asrar-co.com/en/%D8%AC%D9%84%D9%8A%D8%B3%D9%88%D9%84%D9%8A%D8%AF-%D9%83%D8%B1%D9%8A%D9%85-%D8%AA%D8%B1%D8%B7%D9%8A%D8%A8-%D9%84%D9%84%D8%AC%D8%B3%D9%85-80-%D9%85%D9%84/p2098718407
  {
    barcode: "4000196901149",
    name: "Glysolid Skin Cream, 80 ml",
    brand: "Glysolid",
    category: "BEAUTY",
    description:
      "A moisturizing skin cream from Glysolid, presented in an 80 ml pack.",
    price: 11,
    countInStock: 12,
    taxCategory: "S",
    expiryDate: "2029-02-10",
  },
  // Row 116 — https://asrar-co.com/en/dove-go-fresh-roll-on-with-refreshing-cucumber-scent-50ml/p1108253204
  {
    barcode: "6221155607683",
    name: "Dove Go Fresh Cucumber Roll-On, 50 ml",
    brand: "Dove",
    category: "Personal Care",
    description:
      "A Dove Go Fresh roll-on deodorant with a cucumber fragrance, in a 50 ml bottle.",
    price: 21,
    countInStock: 6,
    taxCategory: "S",
  },
  // Row 117 — https://asrar-co.com/en/lexi-fresh-up-beauty-cream-bar-120-gm/p1257120035
  {
    barcode: "8997220602720",
    name: "Royal Lexi Fresh Up Beauty Cream Bar, 120 g",
    brand: "Royal Lexi",
    category: "BEAUTY",
    description:
      "A Fresh Up cleansing bar from the Royal Lexi Beauty Cream Bar range.",
    price: 3.5,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 118 — https://asrar-co.com/en/lexi-beauty-cream-bar-creamy-white-120-gm/p1599541970
  {
    barcode: "8997220604847",
    name: "Royal Lexi Creamy White Baby Cream Soap, 120 g",
    brand: "Royal Lexi",
    category: "BEAUTY",
    description:
      "A Creamy White cleansing bar from Royal Lexi’s baby cream soap range.",
    price: 3.5,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 119 — https://asrar-co.com/en/lexi-fresh-apple-beauty-cream-bar-120-gm/p272785213
  {
    barcode: "8997220602737",
    name: "Royal Lexi Fresh Apple Beauty Cream Bar, 120 g",
    brand: "Royal Lexi",
    category: "BEAUTY",
    description:
      "An apple-scented cleansing bar from the Royal Lexi Beauty Cream Bar range.",
    price: 3.5,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 120 — https://asrar-co.com/ar/lexi-beauty-cream-bar-soft-cream-120-gm/p867030224
  {
    barcode: "8997220604854",
    name: "Royal Lexi Soft Cream Beauty Cream Bar, 120 g",
    brand: "Royal Lexi",
    category: "BEAUTY",
    description:
      "A Soft Cream cleansing bar from the Royal Lexi Beauty Cream Bar range.",
    price: 3.5,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 121 — https://asrar-co.com/en/lexi-beauty-cream-bar-almond-120-gm/p1647279678
  {
    barcode: "8997220602744",
    name: "Royal Lexi Almond Beauty Cream Bar, 120 g",
    brand: "Royal Lexi",
    category: "BEAUTY",
    description:
      "An almond cleansing bar from the Royal Lexi Beauty Cream Bar range.",
    price: 3.5,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 122 — https://asrar-co.com/en/lexi-beauty-cream-bar-sweet-cream-120-gm/p691810771
  {
    barcode: "8997220604878",
    name: "Royal Lexi Sweet Cream Beauty Cream Bar, 120 g",
    brand: "Royal Lexi",
    category: "BEAUTY",
    description:
      "A Sweet Cream cleansing bar from the Royal Lexi Beauty Cream Bar range.",
    price: 3.5,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 123 — https://store.vitacareonline.com/bioderma-photoderm-cream-spf-50-plus-claire-tinted-40ml-1.html
  {
    barcode: "3701129803516",
    name: "Bioderma Photoderm Tinted Cream SPF 50+, 40 ml",
    brand: "Bioderma",
    category: "BEAUTY",
    description: "A tinted sunscreen cream from the Bioderma Photoderm range.",
    price: 85,
    countInStock: 3,
    taxCategory: "S",
    expiryDate: "2028-06-01",
  },
  // Row 124 — https://www.adamonline.com/en/product/502632-dorco-lady-razors-2-blades-5razors
  {
    barcode: "8801038514932",
    name: "Dorco Soft II Pink Women’s Disposable Razors, 5 Pack",
    brand: "Dorco",
    category: "Personal Care",
    description:
      "Five pink Dorco Soft II disposable razors with twin-blade heads.",
    price: 5.75,
    countInStock: 20,
    taxCategory: "S",
  },
  // Row 125 — https://asrar-co.com/en/dorco-soft-ii-twin-blade-disposable-razors-blue-5-razors/p741602288
  {
    barcode: "8801038113913",
    name: "Dorco Soft II Blue Men’s Disposable Razors, 5 Pack",
    brand: "Dorco",
    category: "Personal Care",
    description:
      "Five blue Dorco Soft II disposable razors with twin-blade heads.",
    price: 5.75,
    countInStock: 20,
    taxCategory: "S",
  },
  // Row 127 — https://mohmdpharmacy.com/en/shop/402572-dettol-original-soap-bar-70g-12739
  {
    barcode: "50158973",
    name: "Dettol Original Soap Bar, 70 g",
    brand: "Dettol",
    category: "Personal Care",
    description: "Original Dettol soap in a 70 g bar.",
    price: 3,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 128 — https://theoutlet.sa/en/product/neutrogena-2-salicylic-acid-purifying-face-wash-for-skin-cleansing-200-ml-2/
  {
    barcode: "3574661835587",
    name: "Neutrogena Salicylic Acid Purifying Face Wash, 200 ml",
    brand: "Neutrogena",
    category: "BEAUTY",
    description:
      "A face wash containing 2% salicylic acid, in a 200 ml bottle.",
    price: 33,
    countInStock: 3,
    taxCategory: "S",
  },
  // Row 129 — https://dar3astore.com/hygiene-and-care-ar/mbeauty-collagen-serum-mask-wrinkle-reducer-and-firming-korean/
  {
    barcode: "8809462420737",
    name: "M Beauty Korean Collagen Serum Sheet Mask",
    brand: "M Beauty",
    category: "BEAUTY",
    description: "A single-use Korean facial sheet mask with a collagen serum.",
    price: 10,
    countInStock: 10,
    taxCategory: "S",
  },
  // Row 130 — https://asrar-co.com/ar/mbeauty-vitamins-botanical-mask-1-pcs/p1141462987
  {
    barcode: "8809295012147",
    name: "M Beauty Vitamins Botanical Sheet Mask, 23 ml",
    brand: "M Beauty",
    category: "BEAUTY",
    description:
      "A single-use facial sheet mask from the M Beauty Vitamins Botanical range.",
    price: 10,
    countInStock: 12,
    taxCategory: "S",
  },
  // Row 132 — https://daralamirat.com.sa/en/peppermint-sugar-free-breath-freshener-strips-24-strips/p1121393726
  {
    barcode: "5425010096013",
    name: "PaperMints Mint Breath Strips, 24 Pack",
    brand: "PaperMints",
    category: "Oral Care",
    description: "Sugar-free mint breath strips in a compact 24-strip pack.",
    price: 10,
    countInStock: 24,
    taxCategory: "Z",
  },
  // Row 133 — https://daralamirat.com.sa/en/paper-mints---leaf-mint-cold-capsule---18-capsules/p901030608
  {
    barcode: "5425010092251",
    name: "PaperMints Cool Caps Mint Capsules, 18 Pack",
    brand: "PaperMints",
    category: "Oral Care",
    description: "Mint breath-freshening capsules in an 18-capsule pack.",
    price: 10,
    countInStock: 32,
    taxCategory: "Z",
  },
  // Row 134 — https://kamael.sa/ar/harwjyt-sabwn-alkbryt-100j/p98427886
  {
    barcode: "5019091500882",
    name: "Harrogate Sulphur Soap, 100 g",
    brand: "Harrogate",
    category: "BEAUTY",
    description: "Harrogate sulphur soap in a 100 g cleansing bar.",
    price: 14,
    countInStock: 6,
    taxCategory: "S",
  },
  // Row 135 — https://asrar-co.com/en/al-arays-moroccan-bath-soap-with-olive-oil-750g/p284635881
  {
    barcode: "6287011275243",
    name: "Al Arayes Moroccan Olive Oil Bath Soap, 750 g",
    brand: "Al Arayes",
    category: "BEAUTY",
    description:
      "Traditional Moroccan-style bath soap made with olive oil, in a 750 g tub.",
    price: 27,
    countInStock: 6,
    taxCategory: "S",
  },
  // HDH — Essential Vital skincare line
  {
    name: "HDH Whitening Cream 75ml",
    slug: "hdh-whitening-cream-75ml",
    brand: "HDH",
    category: "BEAUTY",
    description:
      "A lightweight brightening face cream formulated to hydrate and even skin tone for a radiant, healthy-looking complexion. 75ml.",
    price: 59,
    listPrice: 79,
    countInStock: 120,
    lowStockThreshold: 10,
    weight: 0.12,
    taxCategory: "S",
    images: ["/images/HDH-wonder-nobg.png", "/images/HDH-wonder-2.JPG"],
    expiryDate: "2028-06-30",
    tags: ["new-arrival", "featured"],
  },
  {
    name: "HDH Cleanser",
    slug: "hdh-cleanser",
    brand: "HDH",
    category: "BEAUTY",
    description:
      "A gentle daily facial cleanser that removes impurities, excess oil and makeup without stripping the skin barrier.",
    price: 45,
    listPrice: 59,
    countInStock: 90,
    lowStockThreshold: 10,
    weight: 0.15,
    taxCategory: "S",
    images: ["/images/HDH-Cleanser-nobg.png", "/images/HDH-Cleanser-2.JPG"],
    expiryDate: "2028-09-30",
    tags: ["new-arrival"],
  },
  {
    name: "HDH Repair",
    slug: "hdh-repair",
    brand: "HDH",
    category: "BEAUTY",
    description:
      "A restorative skincare treatment designed to soothe, nourish and support the skin barrier for a smoother, healthier appearance.",
    price: 65,
    listPrice: 85,
    countInStock: 75,
    lowStockThreshold: 10,
    weight: 0.15,
    taxCategory: "S",
    images: ["/images/HDH-repair-nobg.png", "/images/HDH-repair-2.JPG"],
    expiryDate: "2028-12-31",
    tags: ["featured"],
  },
];

export const naqaaProducts: IProductInput[] = catalog.map(
  ({
    barcode,
    expiryDate: sourceExpiryDate,
    slug: sourceSlug,
    images: sourceImages,
    listPrice = 0,
    lowStockThreshold,
    weight = 0,
    tags = [],
    ...item
  }) => {
    const slug = sourceSlug ?? `naqaa-${barcode}`;
    const image = sourceImages?.[0] ?? `/images/naqaa/${barcode}.webp`;
    const images = sourceImages?.length ? sourceImages : [image];
    const expiryDate = normalizeExpiryDate(sourceExpiryDate);

    return {
      ...item,
      slug,
      images,
      listPrice,
      lowStockThreshold,
      weight,
      isPublished: !isProductExpired(expiryDate),
      expiryDate,
      tags,
      sizes: [],
      colors: [],
      avgRating: 0,
      numReviews: 0,
      numSales: 0,
      ratingDistribution: [1, 2, 3, 4, 5].map((rating) => ({
        rating,
        count: 0,
      })),
      reviews: [],
      variants: [
        {
          id: slug,
          sku: slug,
          size: "",
          color: "",
          price: item.price,
          listPrice,
          countInStock: item.countInStock,
          image,
          barcode: barcode ?? "",
          weight,
          isDefault: true,
        },
      ],
    };
  },
);

const settings: ISettingInput[] = [
  {
    market: 'SA',
    brand: {
      logoDark: '/icons/EV_org-sky.svg',
      favicon: '/favicon.ico',
      emailLogo: '/icons/EV_org-sky.svg',
      primaryColor: '#eab308',
      accentColor: '#0ea5e9',
      fontFamily: 'cairo',
      socialLinks: [
        { name: 'Instagram', url: 'https://instagram.com/essentialvital' },
        { name: 'X', url: 'https://x.com/essentialvital' },
        { name: 'WhatsApp', url: 'https://wa.me/966500000000' },
      ],
    },
    seo: {
      titleTemplate: '%s | Essential Vital',
      defaultDescription:
        'Discover premium, science-backed supplements designed to support your health and wellness goals.',
      ogImage: '/opengraph-image.png',
      twitterHandle: '',
    },
    features: {
      reviews: true,
      browsingHistory: true,
      cashOnDelivery: true,
    },
    navigation: {
      header: [
        { name: 'Shop', href: '/search' },
        { name: 'Best Sellers', href: '/search?tag=best-seller' },
        { name: 'New Arrivals', href: '/search?tag=new-arrival' },
        { name: 'About Us', href: '/page/about-us' },
        { name: 'Contact Us', href: '/page/contact-us' },
      ],
      footer: [
        {
          title: 'Customer Service',
          links: [
            { name: 'Contact Us', href: '/page/contact-us' },
            { name: 'Shipping', href: '/page/shipping' },
            { name: 'Returns', href: '/page/returns-policy' },
          ],
        },
        {
          title: 'Company',
          links: [
            { name: 'About Us', href: '/page/about-us' },
            { name: 'Privacy Policy', href: '/page/privacy-policy' },
            { name: 'Conditions of Use', href: '/page/conditions-of-use' },
          ],
        },
      ],
    },
    email: {
      senderName: 'Essential Vital',
      senderEmail: 'contact@EssentialVital.com',
      replyTo: '',
    },
    emailTemplates: {
      receipt: {
        subject: 'Order confirmation',
        heading: 'Thank you for your order',
        intro:
          'We have received your order and will notify you when it ships.',
        footer: 'Thank you for shopping with us.',
      },
      review: {
        subject: 'Review your order items',
        heading: 'How was your order?',
        intro: 'Tell us what you think about the products you received.',
        footer: 'Your feedback helps other customers.',
      },
      reset: {
        subject: 'Reset your password',
        heading: 'Reset your password',
        intro:
          'We received a request to reset your password. Use the button below to choose a new one.',
        footer:
          'If you did not request this, you can safely ignore this email.',
      },
      verification: {
        subject: '{token} - Verify your email address',
        heading: 'Verify your email address',
        intro:
          'Thank you for signing up. Enter the verification code below to complete your registration.',
        footer:
          'If you did not request this email, you can safely ignore it.',
      },
    },
    seller: {
      legalNameEn: 'NAKAA ELSEHA MEDICAL PHARMACY',
      legalNameAr: 'صيدلية نقاء الصحة الطبية',
      vatNumber: '310161142300003',
      crNumber: '1185102259',
      nationalAddress: 'RFKB4744',
      street: 'King Fahd Road',
      buildingNumber: '1234',
      citySubdivision: 'Al Olaya',
      city: 'Riyadh',
      postalCode: '12211',
      country: 'SA',
      email: 'contact@EssentialVital.com',
      phone: '+966500000000',
    },
    invoice: {
      prefix: 'NEM',
      sequenceLength: 6,
    },
    common: {
      freeShippingMinPrice: 35,
      isMaintenanceMode: false,
      defaultTheme: 'Light',
      defaultColor: 'Gold',
      pageSize: 9,
      taxRate: 0.15,
      taxInclusive: true,
    },
    site: {
      name: 'Essential Vital',
      description:
        'Discover premium, science-backed supplements designed to support your health and wellness goals. Shop natural, high-quality vitamins, minerals, and herbal formulas for energy, immunity, and overall well-being.',
      keywords: 'supplements, vitamins, minerals, health, wellness, Saudi Arabia',
      url: 'https://www.essentialvital.com',
      logo: '/icons/EV_org-sky.svg',
      slogan: 'Spend less, enjoy more.',
      author: 'Essential Vital',
      copyright: '2025, Essential Vital. All rights reserved.',
      email: 'contact@EssentialVital.com',
      address: 'King Fahd Road, Al Olaya, Riyadh 12211, Saudi Arabia',
      phone: '+966500000000',
    },
    availableLanguages: i18n.locales.map((locale) => ({
      code: locale.code,
      name: locale.name,
    })),
    defaultLanguage: 'en-US',
    carousels: [
      {
        title: 'New Arrivals',
        buttonCaption: 'Shop Now',
        image: '/images/p11-1.jpg',
        url: '/search?tag=new-arrival',
      },
      {
        title: 'Featured Supplements',
        buttonCaption: 'Shop Now',
        image: '/images/p13-1.jpg',
        url: '/search?tag=featured',
      },
      {
        title: 'Best Sellers',
        buttonCaption: 'See More',
        image: '/images/p15-1.jpg',
        url: '/search?tag=best-seller',
      },
    ],
    availableCurrencies: [
      {
        name: 'Saudi Riyal',
        code: 'SAR',
        symbol: 'ر.س',
        convertRate: 1,
        locale: 'en-US',
        decimals: 2,
        isBase: true,
      },
      {
        name: 'United States Dollar',
        code: 'USD',
        symbol: '$',
        convertRate: 0.2667,
        locale: 'en-US',
        decimals: 2,
        isBase: false,
      },
      {
        name: 'Euro',
        code: 'EUR',
        symbol: '€',
        convertRate: 0.245,
        locale: 'en-US',
        decimals: 2,
        isBase: false,
      },
      {
        name: 'UAE Dirham',
        code: 'AED',
        symbol: 'AED',
        convertRate: 0.979,
        locale: 'en-US',
        decimals: 2,
        isBase: false,
      },
    ],
    defaultCurrency: 'SAR',
    availablePaymentMethods: [
      { name: 'Moyasar' },
      { name: 'Cash On Delivery' },
    ],
    defaultPaymentMethod: 'Moyasar',
    availableDeliveryDates: [
      {
        name: 'Tomorrow',
        daysToDeliver: 1,
        shippingPrice: 12.9,
        freeShippingMinPrice: 0,
      },
      {
        name: 'Next 3 Days',
        daysToDeliver: 3,
        shippingPrice: 6.9,
        freeShippingMinPrice: 0,
      },
      {
        name: 'Next 5 Days',
        daysToDeliver: 5,
        shippingPrice: 4.9,
        freeShippingMinPrice: 35,
      },
    ],
    defaultDeliveryDate: 'Next 5 Days',
  },
]

const users: IUserInput[] = [
  {
    name: 'Store Owner',
    email: 'admin@essentialvital.com',
    password: '$2b$12$ZQv0FUpGS.f8m8Hh6uH9suLlmlUUoOsjlZwpkSKf86eX34Qug6PHO',
    role: 'admin',
    emailVerified: new Date('2025-01-01T00:00:00.000Z'),
    verificationToken: null,
    verificationTokenExpires: null,
    paymentMethod: 'Cash On Delivery',
    address: {
      fullName: 'Store Owner',
      street: 'King Fahd Road',
      city: 'Riyadh',
      province: 'Riyadh',
      postalCode: '12211',
      country: 'SA',
      phone: '+966500000001',
    },
  },
]

const webPages: IWebPageInput[] = [
  {
    title: 'About Us',
    slug: 'about-us',
    content: `Welcome to **Essential Vital**, your trusted destination for premium, science-backed supplements. Our mission is to support your health and wellness goals with natural, high-quality vitamins, minerals, and herbal formulas.

At **Essential Vital**, we prioritise customer satisfaction and quality. Our team curates a diverse selection of products for energy, immunity, and overall well-being, with fast shipping, secure payments, and responsive customer support.

Thank you for choosing **Essential Vital** — we look forward to being part of your wellness journey.`,
    isPublished: true,
  },
  {
    title: 'Contact Us',
    slug: 'contact-us',
    content: `We are here to help. If you have any questions, concerns, or feedback, please reach out.

**Customer Support**
- Email: contact@EssentialVital.com
- Phone: +966500000000
- Live chat available on our website.

**Head Office**
- Address: King Fahd Road, Al Olaya, Riyadh 12211, Saudi Arabia
- Phone: +966500000000

We look forward to assisting you. Your satisfaction is our priority.`,
    isPublished: true,
  },
  {
    title: 'Privacy Policy',
    slug: 'privacy-policy',
    content: `**Effective Date:** January 1, 2025

## 1. Who We Are

Essential Vital ("we", "us", or "our") operates the website and e-commerce platform at https://www.essentialvital.com. We are the data controller responsible for your personal information.

**Contact:** contact@EssentialVital.com — King Fahd Road, Al Olaya, Riyadh 12211, Saudi Arabia

## 2. Information We Collect

We collect identity, contact, financial, transaction, technical, usage, and marketing data as needed to process orders and provide support.

## 3. How We Use Your Information

We use your data to process orders and payments, comply with tax and consumer-protection laws, detect fraud, and improve our service, with consent for marketing.

## 4. Cookies

We use strictly necessary, analytics, marketing, and preference cookies. Manage preferences via the cookie banner or browser settings.

## 5. Sharing

We share data with payment processors, delivery partners, email providers, and cloud infrastructure only as needed. We do not sell personal information.

## 6. Retention

Account data is kept while active plus 3 years; order records 7 years for tax compliance; marketing consent until withdrawn.

## 7. Your Rights

Contact contact@EssentialVital.com to access, correct, or delete your data. We respond within 30 days.

## 8. Security

HTTPS, tokenised payments, bcrypt password hashing, and regular security reviews.`,
    isPublished: true,
  },
  {
    title: 'Conditions of Use',
    slug: 'conditions-of-use',
    content: `By using the Essential Vital website and placing orders, you agree to these conditions of use.

## 1. Accounts

You are responsible for maintaining the confidentiality of your account credentials and for all activity under your account.

## 2. Orders and Pricing

All prices are in Saudi Riyal (SAR) unless stated otherwise and include applicable VAT. We reserve the right to cancel orders in cases of pricing errors or suspected fraud.

## 3. Product Information

We make every effort to display product information accurately. Colours and images may vary slightly from the actual product.

## 4. Limitation of Liability

Essential Vital is not liable for indirect or consequential damages arising from use of the site or products, to the extent permitted by law.

## 5. Governing Law

These conditions are governed by the laws of the Kingdom of Saudi Arabia.

Contact: contact@EssentialVital.com`,
    isPublished: true,
  },
  {
    title: 'Returns Policy',
    slug: 'returns-policy',
    content: `## Returns and Refunds

We want you to be happy with your purchase. If you are not satisfied, you may request a return within the applicable window.

## Eligible Items

- Unopened products in original packaging within 14 days of delivery.
- Defective or damaged items reported within 7 days of delivery.

## Non-Returnable Items

- Opened or used supplements (for health and safety reasons) are final sale.
- Gift cards are non-returnable and non-refundable.

## Refunds

Approved refunds are issued to the original payment method. Processing times depend on the payment provider.

## How to Return

Contact contact@EssentialVital.com with your order number and reason. Our team will guide you through the process.

Essential Vital — contact@EssentialVital.com`,
    isPublished: true,
  },
  {
    title: 'Shipping',
    slug: 'shipping',
    content: `## Shipping Policy

## Delivery Areas

We deliver across the Kingdom of Saudi Arabia. Delivery times depend on the selected shipping option at checkout.

## Shipping Options

- Tomorrow: 1 business day.
- Next 3 Days: 3 business days.
- Next 5 Days: 5 business days (free shipping on orders above 35 SAR).

## Shipping Costs

Shipping costs are calculated at checkout based on the selected delivery option and destination.

## Order Tracking

Once your order ships, you will receive a tracking number by email.

## Contact

For shipping inquiries: contact@EssentialVital.com`,
    isPublished: true,
  },
]

export const productionAdminTemplate: IUserInput = {
  name: 'TODO: admin name',
  email: 'TODO: admin@example.com',
  password: 'REPLACE_WITH_A_BCRYPT_HASH',
  role: 'admin',
  emailVerified: null,
  paymentMethod: 'Cash On Delivery',
  address: {
    fullName: 'TODO: admin full name',
    street: 'TODO: street',
    city: 'Riyadh',
    province: 'Riyadh',
    postalCode: '12211',
    country: 'SA',
    phone: '+9665XXXXXXXX',
  },
}

export const productionProductTemplate: IProductInput = {
  name: 'TODO: product name',
  slug: 'TODO-product-slug',
  category: 'TODO: category',
  images: ['TODO: /images/product-primary.jpg'],
  brand: 'TODO: brand',
  description: 'TODO: product description',
  isPublished: false,
  taxCategory: 'S',
  exemptionReasonCode: undefined,
  returnPolicy: 'return_and_refund',
  price: 0,
  listPrice: 0,
  countInStock: 0,
  lowStockThreshold: 5,
  weight: 0,
  expiryDate: null,
  tags: [],
  sizes: ['M'],
  colors: [],
  variants: [
    {
      id: 'TODO-variant-id',
      sku: 'TODO-SKU',
      size: 'M',
      color: '',
      price: 0,
      listPrice: 0,
      countInStock: 0,
      image: 'TODO: /images/product-primary.jpg',
      barcode: '',
      weight: 0,
      isDefault: true,
    },
  ],
  avgRating: 0,
  numReviews: 0,
  ratingDistribution: [
    { rating: 1, count: 0 },
    { rating: 2, count: 0 },
    { rating: 3, count: 0 },
    { rating: 4, count: 0 },
    { rating: 5, count: 0 },
  ],
  reviews: [],
  numSales: 0,
}

export const productionWebPageTemplate: IWebPageInput = {
  title: 'TODO: page title',
  slug: 'TODO-page-slug',
  content: 'TODO: page content (Markdown is supported)',
  isPublished: true,
}

export const productionData: Data = {
  settings,
  users,
  products: naqaaProducts,
  reviews: [],
  webPages,
  headerMenus: [],
  carousels: [],
}

const PLACEHOLDER_PATTERN = /TODO:|REPLACE_WITH|CHANGEME/i
const BCRYPT_PATTERN = /^\$2[aby]\$\d{2}\$/

function collectPlaceholders(
  value: unknown,
  path: string,
  found: string[]
): void {
  if (typeof value === 'string') {
    if (PLACEHOLDER_PATTERN.test(value)) found.push(path)
    return
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) =>
      collectPlaceholders(entry, `${path}[${index}]`, found)
    )
    return
  }
  if (value && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) {
      collectPlaceholders(entry, `${path}.${key}`, found)
    }
  }
}

export function validateProductionData(data: Data = productionData): string[] {
  const problems: string[] = []

  collectPlaceholders(data, 'productionData', problems)

  if (data.settings.length !== 1) {
    problems.push('settings must contain exactly one store configuration')
  }

  const setting = data.settings[0]
  if (setting) {
    if (!setting.availableCurrencies.some((currency) => currency.isBase))
      problems.push('settings.availableCurrencies needs one base currency')
    if (
      !setting.availableCurrencies.some(
        (currency) => currency.code === setting.defaultCurrency
      )
    )
      problems.push('settings.defaultCurrency is not in availableCurrencies')
    if (
      !setting.availableLanguages.some(
        (language) => language.code === setting.defaultLanguage
      )
    )
      problems.push('settings.defaultLanguage is not in availableLanguages')
    if (
      !setting.availablePaymentMethods.some(
        (method) => method.name === setting.defaultPaymentMethod
      )
    )
      problems.push('settings.defaultPaymentMethod is not enabled')
    if (
      !setting.availableDeliveryDates.some(
        (date) => date.name === setting.defaultDeliveryDate
      )
    )
      problems.push('settings.defaultDeliveryDate is not available')
    if (setting.carousels.length === 0)
      problems.push('settings.carousels needs at least one slide')
  }

  if (!data.users.some((user) => user.role === 'admin'))
    problems.push('users needs at least one admin account')

  const seenEmails = new Set<string>()
  for (const [index, user] of data.users.entries()) {
    const label = `users[${index}]`
    const email = user.email.trim().toLowerCase()
    if (seenEmails.has(email)) problems.push(`${label}.email is duplicated`)
    seenEmails.add(email)
    if (!BCRYPT_PATTERN.test(user.password))
      problems.push(`${label}.password must be a bcrypt hash`)
    if (user.role === 'admin' && !user.emailVerified)
      problems.push(`${label}.emailVerified must be set for an admin`)
    if (!normalizeSaudiPhone(user.address.phone))
      problems.push(`${label}.address.phone must be a Saudi mobile number`)
  }

  if (data.products.length === 0)
    problems.push('products needs at least one real product')

  const seenSlugs = new Set<string>()
  const seenSkus = new Set<string>()
  for (const [index, product] of data.products.entries()) {
    const label = `products[${index}]`
    if (seenSlugs.has(product.slug))
      problems.push(`${label}.slug is duplicated`)
    seenSlugs.add(product.slug)
    if (product.images.length === 0)
      problems.push(`${label}.images needs at least one image`)
    if (product.price <= 0)
      problems.push(`${label}.price must be greater than zero`)
    if (product.variants?.length) {
      const defaults = product.variants.filter((variant) => variant.isDefault)
      if (defaults.length !== 1)
        problems.push(`${label}.variants needs exactly one default variant`)
      for (const variant of product.variants) {
        if (seenSkus.has(variant.sku))
          problems.push(`${label}.variants has a duplicate SKU: ${variant.sku}`)
        seenSkus.add(variant.sku)
        if (variant.price <= 0)
          problems.push(
            `${label}.variants[${variant.sku}].price must be greater than zero`
          )
      }
    }
  }

  const seenPageSlugs = new Set<string>()
  for (const [index, page] of data.webPages.entries()) {
    if (seenPageSlugs.has(page.slug))
      problems.push(`webPages[${index}].slug is duplicated`)
    seenPageSlugs.add(page.slug)
  }

  return problems
}

export function assertProductionDataReady(data: Data = productionData): void {
  const problems = validateProductionData(data)
  if (problems.length > 0) {
    throw new Error(
      `Production seed data is not ready:\n- ${problems.join('\n- ')}`
    )
  }
}

export default productionData
