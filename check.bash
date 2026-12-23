# Register (saves the cookie to a file)
curl -i -c jar.txt -X POST http://localhost:5000/api/auth/register -H "Content-Type: application/json" -d "{\"name\":\"Test User\",\"email\":\"test@store.com\",\"password\":\"Password123!\"}"

# Who am I (uses the cookie)
curl -i -b jar.txt http://localhost:5000/api/auth/me

# Login as admin, then call the admin route
curl -i -c admin.txt -X POST http://localhost:5000/api/auth/login -H "Content-Type: application/json" -d "{\"email\":\"admin@store.com\",\"password\":\"Password123!\"}"
curl -i -b admin.txt http://localhost:5000/api/admin/ping

# Customer calling the admin route (must be 403)
curl -i -b jar.txt http://localhost:5000/api/admin/ping