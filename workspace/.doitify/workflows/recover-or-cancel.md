# Recover or cancel

1. Determine whether the last operation failed or merely lost its response.
2. Re-read the actual resource and receipt where available.
3. If ambiguous, stop side effects and request reconciliation; no generic retry.
4. If safely retryable, use the same server-supported operation key within limits.
5. Refresh versions before writing; preserve human changes.
6. Cancel managed work only through the existing supported control path.
7. Do not treat a cancellation request as acknowledgment that the worker stopped.
8. Preserve unsent evidence and end only resources owned by the current session.

No local file acts as a shared task lease, server receipt or cancellation ACK.
