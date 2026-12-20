# Security Requirements

## 1. Overview

This document defines the security, validation, rate-limiting, and privacy requirements for both the **Public Website** (anonymous guest sessions) and the **Admin Panel** (authenticated administrators).

---

## 2. Guest Session Security

| ID | Requirement |
| :--- | :--- |
| `NFR-SEC-GUEST-001` | Guest session tokens MUST be generated using a cryptographically secure pseudo-random number generator (CSPRNG) with sufficient entropy (e.g., at least 128–256 bits). |
| `NFR-SEC-GUEST-002` | Guest session tokens MUST be opaque identifiers and MUST NOT encode PII, predictable sequences, or client-forged values. |
| `NFR-SEC-GUEST-003` | If stored in cookies, guest session cookies MUST use `HttpOnly`, `SameSite=Lax` (or `Strict`), and `Secure` (in HTTPS environments). |
| `NFR-SEC-GUEST-004` | Like/Unlike actions MUST validate that the target game exists and is `Published`, and enforce server-side uniqueness per `(guest_session, game)`. |

---

## 3. Admin Authentication & Password Requirements

| ID | Requirement |
| :--- | :--- |
| `NFR-SEC-AUTH-001` | Admin passwords MUST be hashed using a modern, salted, memory-hard or adaptive one-way hashing algorithm (e.g., Argon2id or bcrypt). Plaintext or reversible encryption is strictly prohibited. |
| `NFR-SEC-AUTH-002` | Login failure responses MUST be generic (e.g., "Invalid username or password") to prevent username enumeration. |
| `NFR-SEC-AUTH-003` | Admin login endpoints MUST enforce brute-force protections (rate limiting and/or temporary exponential backoff/lockout after repeated failed attempts). |
| `NFR-SEC-AUTH-004` | **[Recommendation]** Minimum password policy: at least 10–12 characters, rejecting common/breached passwords. |

---

## 4. Admin Session Management

| ID | Requirement |
| :--- | :--- |
| `NFR-SEC-SESS-001` | Admin sessions MUST be authenticated via secure, signed, or server-stored tokens (`HttpOnly`, `Secure`, `SameSite` cookies or equivalent secure mechanism). |
| `NFR-SEC-SESS-002` | Admin sessions MUST enforce both an **idle timeout** and an **absolute maximum lifetime**. |
| `NFR-SEC-SESS-003` | Logging out MUST immediately invalidate the server-side session/token. |
| `NFR-SEC-SESS-004` | Changing an administrator's password, deactivating their account, or changing their role MUST invalidate their existing active sessions. |

---

## 5. Role-Based Access Control (RBAC)

| ID | Requirement |
| :--- | :--- |
| `NFR-SEC-RBAC-001` | Every Admin Panel route and API endpoint MUST verify both authentication and role authorization on the server side (UI hiding alone is insufficient). |
| `NFR-SEC-RBAC-002` | Endpoints for managing administrator accounts and roles MUST strictly allow `Super Admin` only and reject `Admin` requests with HTTP `403 Forbidden`. |
| `NFR-SEC-RBAC-003` | The system MUST enforce `BR-008` (preventing removal/demotion of the last active `Super Admin`). |

---

## 6. File Upload Security

| ID | Requirement |
| :--- | :--- |
| `NFR-SEC-UPL-001` | All uploads MUST be restricted to authenticated administrators. Public visitors MUST NOT have any file upload capability. |
| `NFR-SEC-UPL-002` | Server MUST validate file extension, MIME type, file size, and file magic bytes/headers. |
| `NFR-SEC-UPL-003` | Uploaded filenames MUST be replaced with server-generated random identifiers to prevent path traversal (`../`) and filename collisions. |
| `NFR-SEC-UPL-004` | Uploaded media MUST be served with safe `Content-Type` headers and `X-Content-Type-Options: nosniff` so browsers never execute uploaded files as scripts. |
| `NFR-SEC-UPL-005` | Executable files, scripts, and active HTML/SVG payloads MUST be rejected. |

---

## 7. API & Application Security

| ID | Requirement |
| :--- | :--- |
| `NFR-SEC-API-001` | All state-changing endpoints (both public like/unlike and admin CMS operations) MUST be protected against Cross-Site Request Forgery (CSRF). |
| `NFR-SEC-API-002` | All user- and admin-supplied inputs MUST be validated and parameterized to prevent SQL/NoSQL injection and command injection. |
| `NFR-SEC-API-003` | Any rich-text or HTML content rendered on the public website MUST be sanitized against Cross-Site Scripting (XSS). |
| `NFR-SEC-API-004` | External video URLs MUST be validated against an `http://` / `https://` allowlist and rendered safely (e.g., sandboxed iframe attributes if embedded). |
| `NFR-SEC-API-005` | All public deployments MUST use HTTPS/TLS (mandatory for admin authentication and secure session cookies); HTTP requests SHOULD redirect to HTTPS. |
| `NFR-SEC-API-006` | Error responses MUST NOT leak stack traces, internal paths, or database details to clients. |

### 7.1 Web Server & HTTPS Deployment Options (Under Evaluation)
The application is intended to run as a single Rust service without Nginx in the initial architecture. Two HTTPS deployment options are under evaluation (see [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md)):
1. **Direct HTTPS in Rust:** TLS termination handled directly within the Rust HTTP server.
2. **Caddy Reverse Proxy:** Caddy in front of the Rust service for automatic HTTPS certificate management.

Regardless of the chosen option, the application MUST remain compatible with running behind a reverse proxy (e.g., trusting `X-Forwarded-Proto` / `X-Forwarded-For` only from configured trusted proxy addresses so `Secure` cookies and rate limiting behave accurately).

---

## 8. Rate Limiting

| Endpoint / Action | Target | Purpose |
| :--- | :--- | :--- |
| **Admin Login** | IP + Username | Prevent credential stuffing and brute-force attacks. |
| **Guest Like / Unlike** | IP + Guest Session | Prevent automated like-spamming and database flooding. |
| **Public Search / Filter** | IP | Prevent scraping abuse and expensive query exhaustion. |
| **Admin Media Upload** | Admin Session | Prevent storage exhaustion. |

---

## 9. Privacy Considerations

- **Zero PII for Public Visitors:** Visitors do not register or provide names, emails, or phone numbers.
- **Minimal Guest Data:** Guest sessions store only an opaque token and timestamps/liked game references.
- **Admin Data Protection:** Admin credentials and activity logs are accessible only to authorized `Super Admin` users and never exposed on public endpoints.
