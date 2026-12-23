# Public catalog, search, filter, sort, page
curl "http://localhost:5000/api/products"
curl "http://localhost:5000/api/products?q=mouse"
curl "http://localhost:5000/api/products?category=Books&sort=price_desc"
curl "http://localhost:5000/api/products?page=2&limit=5"

# Seller1 logs in and creates a product
curl -c s1.txt -X POST http://localhost:5000/api/auth/login -H "Content-Type: application/json" -d "{\"email\":\"seller1@store.com\",\"password\":\"Password123!\"}"
curl -b s1.txt -X POST http://localhost:5000/api/products -H "Content-Type: application/json" -d "{\"title\":\"Test Item\",\"description\":\"A test product for checks\",\"priceCents\":1500,\"category\":\"Home\",\"stock\":5}"

# Seller2 tries to edit seller1's product (use the id from the response above): must be 403
curl -c s2.txt -X POST http://localhost:5000/api/auth/login -H "Content-Type: application/json" -d "{\"email\":\"seller2@store.com\",\"password\":\"Password123!\"}"
curl -i -b s2.txt -X PATCH http://localhost:5000/api/products/PRODUCT_ID -H "Content-Type: application/json" -d "{\"title\":\"Hacked title\"}"