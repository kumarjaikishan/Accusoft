# Coding Standards & Guidelines — Accusoft

## 💻 Frontend (React 19 + Vite)
1. **Functional Components**: Use modern functional components with hooks (`useState`, `useEffect`, `useCallback`, `useMemo`, `useSelector`, `useDispatch`).
2. **Lazy Loading**: Route pages in `App.jsx` must use `React.lazy()` and Suspense to keep the initial bundle lightweight.
3. **Icons**: Always import icons from `lucide-react` with descriptive names.
4. **Notifications**: Use `sonner` / `toast` for modern toast alerts.
5. **State Management**:
   - Complex global state (auth, theme) belongs in Redux (`Frontend/src/store/`).
   - Ephemeral UI states (modals, active tabs, form inputs) belong in local component state.

---

## ⚙️ Backend (Dual-Backend Parity: Node.js `server/` + Rust `server-rust/`)
1. **Always Update Both Backends**: Any backend feature, bug fix, endpoint, auth/permission rule, schema/index update, or response-format change **MUST** be implemented in **both** `server/` (Node.js) **and** `server-rust/` (Rust) in the same task — never omit either server unless the user explicitly requests one only.
2. **Parity Requirements**: Keep route paths, HTTP methods, status codes (especially `401 "Access token expired"` / `403 "Invalid Token"` for frontend auto-refresh), JSON response shapes, and zero-knowledge Vault guarantees identical across both servers.
3. **Node.js Controller Pattern**: Keep route handlers in `server/controller/` and wire them cleanly in `server/router/route.js`.
4. **Rust Route Pattern**: Keep handlers in `server-rust/src/routes/` and wire them cleanly in `server-rust/src/main.rs`.
5. **Error Handling**: Use `try/catch` / `asyncHandler` and custom `ApiError` in Node.js; use `ApiResult` / `ApiError` in Rust.
6. **Database Queries**: Always index queried fields (e.g., `userId`, `email`), use `.lean()` for read-only Mongoose queries, and use projections in both servers.
7. **Auth Middleware**: Authenticated routes must use `authmiddlewre` (Node.js) and `AuthUser` (Rust).
8. **Verification**: After backend changes, verify Node.js syntax (`node -c`) and Rust compilation (`cargo check --release --offline` or `cargo build --release`).
