# Deploying FitTrack to AWS

These files are templates: they have not been run against a real AWS account. Expect to adjust names and IAM permissions.

## Target layout

```
Route 53 / ACM (HTTPS) -> Application Load Balancer
                              |-> ECS Fargate service "web"  (port 3000)
                              |       |-- API_URL -> internal API address
                              |-> ECS Fargate service "api"  (port 4000, health check /health)
                                          |-> RDS PostgreSQL 16 (private subnets)
```

## Steps

1. **RDS**: create a PostgreSQL 16 instance in private subnets (db.t4g.micro is enough). Security group: allow 5432 only from the API's security group.
2. **ECR**: create two repositories, `fittrack-api` and `fittrack-web`.
3. **Secrets**: store `JWT_SECRET`, the DB password and `ADMIN_PASSWORD` in Secrets Manager. Reference them from the ECS task definition.
4. **API task** environment: `DATABASE_URL` (RDS endpoint, add `?sslmode=require` if you enforce TLS), `JWT_SECRET`, `COOKIE_SECURE=true`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NODE_ENV=production`. Migrations run automatically on start.
5. **Web task**: built with `API_URL` pointing at the API (an internal ALB listener or ECS Service Connect name such as `http://api:4000`). The value is baked in at build time, so rebuild the web image if it changes.
6. **ALB**: HTTPS listener with an ACM certificate; route everything to `web`. The API stays internal because the browser only calls the web origin. Health checks: web `/login`, api `/health`.
7. **GitHub**: add repository variables `AWS_REGION`, `ECR_API_REPO`, `ECR_WEB_REPO`, `API_INTERNAL_URL`, `ECS_CLUSTER`, `ECS_API_SERVICE`, `ECS_WEB_SERVICE` and secret `AWS_DEPLOY_ROLE_ARN` (an IAM role trusting GitHub OIDC with ECR push and `ecs:UpdateService`). Run **Deploy to AWS** from the Actions tab.

## Cheaper alternatives

- Render (two web services) + Neon (free PostgreSQL): set the same environment variables and point the web build's `API_URL` at the API's public URL.
- S3 is not needed: FitTrack stores no uploaded files.

## After deploying

- Open `/health` on the API and `/docs` for the Swagger UI.
- Confirm the login cookie shows `HttpOnly` and `Secure` in browser dev tools.
- Rotate `ADMIN_PASSWORD` after the first login.
