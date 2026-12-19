// "Load demo data": 8 Bangladeshi categories + 64 products. Everything is flagged demo:true so it can be removed again.
import { db, F } from "./firebase.js";
import { resetCatalog, log } from "./util.js";

const C = [
  ["fashion", "Fashion", "ফ্যাশন", "👕", 1200, ["Cotton Panjabi", "Men's Polo Shirt", "Jamdani Saree", "Women's Kurti", "Denim Jeans", "Leather Belt", "Canvas Sneakers", "Winter Jacket"]],
  ["electronics", "Electronics", "ইলেকট্রনিক্স", "🎧", 1500, ["Bluetooth Earbuds", "Power Bank 10000mAh", "LED Desk Lamp", "Smart Watch", "USB-C Cable", "Wireless Mouse", "Bluetooth Speaker", "HD Webcam"]],
  ["groceries", "Groceries", "মুদি", "🛒", 400, ["Miniket Rice 5kg", "Mustard Oil 1L", "Pure Honey 500g", "Red Lentil 1kg", "Premium Dates 500g", "Tea Leaf 400g", "Pure Ghee 500g", "Black Seed Oil"]],
  ["beauty", "Beauty", "বিউটি", "💄", 450, ["Aloe Vera Gel", "Sunscreen SPF50", "Herbal Shampoo", "Face Wash", "Lip Balm", "Hair Oil", "Perfume Spray", "Face Serum"]],
  ["home", "Home & Kitchen", "হোম ও কিচেন", "🏠", 900, ["Bedsheet Set", "Non-stick Pan", "Steel Water Bottle", "Storage Box", "Wall Clock", "Cushion Cover", "Electric Kettle", "Rice Cooker"]],
  ["mobile", "Mobile Accessories", "মোবাইল এক্সেসরিজ", "📱", 350, ["Phone Case", "Screen Protector", "Fast Charger 33W", "Phone Stand", "Selfie Stick", "Car Phone Holder", "OTG Adapter", "Memory Card 64GB"]],
  ["kids", "Kids & Toys", "শিশু ও খেলনা", "🧸", 600, ["Toy Car Set", "Baby Lotion", "Story Book Set", "School Bag", "Building Blocks", "Baby Diapers", "Drawing Kit", "Feeding Bottle"]],
  ["sports", "Sports", "স্পোর্টস", "⚽", 700, ["Football", "Badminton Racket", "Yoga Mat", "Dumbbell Set", "Cricket Bat", "Skipping Rope", "Gym Gloves", "Water Jug"]],
];
const MULT = [.5, .7, .9, 1, 1.2, 1.5, 1.8, 2.2];

export async function loadDemo() {
  const b = F.writeBatch(db);
  C.forEach(([id, name, nameBn, icon, base, names], ci) => {
    b.set(F.doc(db, "categories", id), { name, nameBn, icon, order: ci, demo: true });
    names.forEach((title, j) => {
      const price = Math.round(base * MULT[j] / 10) * 10 - 1, sale = j % 3 === 0 ? Math.round(price * .85 / 10) * 10 - 1 : 0;
      b.set(F.doc(F.collection(db, "products")), { title, titleBn: "", category: id, price, salePrice: sale, stock: j === 7 ? 3 : 10 + (j * 7 + ci * 3) % 40, sold: (j * 13 + ci * 7) % 60, sku: `KB-${id.slice(0, 3).toUpperCase()}-${j + 1}`, tags: [id, name.toLowerCase()], emoji: icon, images: [], desc: `${title} — authentic quality with fast delivery across Bangladesh. Replace this demo text from Admin → Products.`, status: "published", featured: j === 0, demo: true, createdAt: F.serverTimestamp() });
    });
  });
  await b.commit(); resetCatalog(); log("demo data loaded");
}

export async function resetDemo() {
  const b = F.writeBatch(db);
  for (const c of ["products", "categories"]) (await F.getDocs(F.query(F.collection(db, c), F.where("demo", "==", true)))).forEach(d => b.delete(d.ref));
  await b.commit(); resetCatalog(); log("demo data removed");
}
