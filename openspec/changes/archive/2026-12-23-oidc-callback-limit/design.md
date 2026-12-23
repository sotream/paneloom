## Decisions

- **A window of its own, with the same number.** The window of `/api/v1` also refuses valid sessions and tokens from an address that is over the limit. Shared, ten failed sign-ins in an office would sign everybody there out of the API for a minute.
- **A place is taken before the provider is called and given back after a sign-in.** Counting only after the answer would let a burst of parallel requests through.
- **An outage of the provider counts too.** Telling a refusal from an outage would leave the calls unlimited exactly when the provider is in trouble. The cost is small: nobody can sign in then, and people who are signed in are not affected.
- **The present notice, "Sign-in did not work. Try again."** A new sentence needs the designer and helps few people: the limit is ten failures a minute.
- **The metric label stays `auth_failures`,** so the existing alert covers it.
- `/auth/login` is not limited: it only redirects.
