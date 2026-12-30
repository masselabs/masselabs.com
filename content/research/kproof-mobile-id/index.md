---
title: "On-Device Zero-Knowledge Proofs and EVM Verification for Korea’s National Mobile ID"
description: "How KProof turns signed Korean Mobile ID claims into proofs on a phone, and why a service can reject a proof that an EVM verifier accepts."
slug: "kproof-mobile-id"
type: "technical-report"
publisher: "Masse Labs"
authors:
  - name: "Sooyoung Hyun"
  - name: "Jaehyuk Hyun"
date: "2026-12-29"
language: en
status: published
tags: ["KProof", "Digital Identity", "Zero-Knowledge Proofs", "Noir", "Mobile Proving", "Ethereum"]
featured: true
repository: "https://github.com/masselabs/kproof"
commit: "20c34364cbcd0d865c4e8a93f34371eecd7d78ff"
---

## Abstract

In one KProof integration test, a verifier contract returns `true` and the service rejects the proof. A synthetic credential signed by a test issuer satisfies the condition “born in 1985.” The proof is valid. But the scope differs from the one the service requested, and the service does not trust the key that signed the credential’s status statement.

The test illustrates two questions that arise when a service accepts a government-issued credential. **How can a phone prove that a signed attribute meets a condition? How does the service decide whether to accept that proof?**

KProof generates proofs of credential possession, age, and residence from Korea’s mobile resident registration card and mobile driver’s license. We retained the issuers’ existing signature format and built a mobile prover whose output can be verified in a browser, on a server, or by an EVM smart contract.

This report covers [commit `20c34364`](https://github.com/masselabs/kproof/commit/20c34364cbcd0d865c4e8a93f34371eecd7d78ff), dated December 24, 2026. At that revision, KProof had received KOMSCO approval to connect to the production Mobile ID system and was in testing.

## 1. Importing a credential and answering a request

Consider a retailer that needs to know whether a customer is at least 19. The retailer has no reason to keep an exact date of birth or to recognize the same credential at the next checkout.

A user imports a credential into KProof once through Korea’s official Mobile ID app. The phone then generates a fresh proof for each request. This separates the handling of the original credential from the verification of a customer’s eligibility.

```mermaid How a phone imports a credential and returns a proof to a service
sequenceDiagram
    participant I as Mobile ID app
    participant P as KProof app
    participant K as KProof server
    participant S as Service
    P->>K: One-time public key
    K-->>P: Signed import request
    P->>I: Request credential
    I-->>P: Encrypted response after consent
    P->>K: Wrapped content key
    K-->>P: Key re-encrypted to the one-time public key
    P->>K: Credential ID and issuer DID
    K-->>P: Signed status statement
    S->>K: Conditions and scope
    K-->>S: Request ID and deep link
    S->>P: QR code or deep link
    P->>P: Authenticate user and check status
    P->>P: Generate and verify proof
    P->>K: Proof and public inputs
    K-->>S: Proof response
    S->>S: Check request and verify proof
```

For each import, the phone generates a one-time RSA-2048 key pair. The KProof server signs a request containing the public key. The official Mobile ID app encrypts its response and wraps the content key for the KProof server. The app sends only that wrapped key to the server, which re-encrypts it to the phone's one-time public key. KProof then decrypts the response on the phone and checks that it answers the original request. The encrypted credential itself is never sent to the server. The one-time private key is discarded at the end of the import.

KProof protects stored credentials with Keychain on iOS and with Keystore and AES-GCM on Android. Each approval prompts the user to authenticate through the operating system before the app reads the credential again.

A separate phone identity check ties the selected credential to the person completing that check. During verification, the KProof server temporarily processes the Korean identity-linking value, CI, in memory. When all stored credentials refer to the same person, the app sends the name and date of birth to prefill the verification page. The app verifies the signed result, checks its expiration, and compares the verified name and date of birth with the selected credential before proving.

The app enforces this check. A relying service cannot infer from the zero-knowledge proof alone that the phone identity check took place. The description of server-side CI handling reflects Masse Labs’ operating procedure. The public repository covers the app’s handling of requests and responses.

[Credential import](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/app/src/services/idImport.ts) · [Phone identity verification](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/app/src/services/identityVerification.ts) · [Approval flow](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/app/src/services/answerFlow.ts)

## 2. Computing a condition over the bytes the issuer signed

For an age check, comparing two dates is straightforward. The harder part is establishing that the date used in the comparison is the one the issuer signed.

### Reading a claim from signed JSON

In the Mobile ID credentials KProof processes, the name, date of birth, and address arrive as separately signed entries. Their lengths vary, so an attribute can occur at a different byte offset in each credential.

The app locates the values in the signed byte string and supplies offsets and lengths to the circuit. The Noir circuit hashes the signed portion with SHA-256 and verifies the issuer’s ECDSA P-256 signature. It checks that the proposed offsets fall inside the signed data, that the surrounding field names and value boundaries match the expected structure, and that each claim has the required type. The values read from those bytes become the inputs to the eligibility check.

Even an age proof verifies the name entry. KProof needs both name and date of birth to derive one of the identifiers used to detect repeat participation. Two valid signatures could otherwise describe different credentials. The circuit requires both entries to share the **holder DID, credential ID, and issuer public key**.

### Establishing which issuers to trust

A signature establishes that a particular key signed the data. A service also needs a basis for trusting that key to issue this type of credential and for treating the credential as active.

Our earlier design arranged authorized issuer keys in a Merkle tree. The circuit checked membership, and verifiers had to follow changes to the trusted root as the list evolved.

On December 24, 2026, we moved the issuer public key into the second version of the credential status statement, `kproof-status-v2`. The KProof status service checks the credential’s status, the issuer’s registration, and its key before signing the following message.

| Signed field | Size |
|---|---:|
| Message format identifier | 16 bytes |
| SHA-256 digest of the credential ID | 32 bytes |
| X and Y coordinates of the issuer’s P-256 public key | 64 bytes |
| First and last day of validity | 8 bytes |
| **Total** | **120 bytes** |

The circuit verifies the status signature and checks that the credential ID and issuer key are the ones it used for the signed claims. The proof date must fall within the statement’s validity window. The service compares the public hash of the status signing key with the value it trusts for the selected environment.

Verifiers no longer need to track an issuer-list root. They rely on the KProof status service to check issuer authorization and credential status accurately. The phone can reuse an unexpired statement, so a change in status may take time to reach a verifier.

[Issuer and status circuit](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/circuits/mdl/kr-issuer-sig/src/lib.nr) · [Status lookup](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/app/src/services/credentialStatus.ts) · [Design change](https://github.com/masselabs/kproof/commit/1f1d685b42c777b2c75a039f590ab7fb0007003b)

## 3. What can the three circuits prove?

| Circuit | Version | Statement |
|---|---:|---|
| [Possession](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/circuits/mdl/kr-ownership/src/main.nr) | v6 | The prover holds signed name and birth entries from one credential with a valid status statement. |
| [Age](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/circuits/mdl/kr-age/src/main.nr) | v9 | The signed date of birth satisfies the requested conditions. |
| [Residence](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/circuits/mdl/kr-region/src/main.nr) | v8 | The signed address belongs to one of the permitted areas. |

For possession proofs, the app sets both the disclosure flags and the attribute commitment to zero. The SDK checks both fields to reject an attribute comparison that the service did not request.

### Changing an age policy without changing the circuit

A service selects digits from the eight-digit birth date (`YYYYMMDD`). It can specify a range or, for a single position, a set of allowed digits. The circuit accepts up to 16 conditions. All conditions in a group must hold, and satisfying any one group is sufficient.

A single request could admit people born in June in the 1990s or in December in the 2000s. The proof does not identify the matching group. A service can change the combination of supported conditions without recompiling the circuit or redeploying its verifier.

The circuit reads no clock. The service chooses a reference date and translates the age requirement into a birth-date range. For December 29, 2026 in Korea, the SDK’s `ageAtLeast(19, date)` accepts a birth date of December 29, 2007 and rejects December 30, 2007.

**Two requests with the same meaning can have different commitments.** The SDK encodes each condition in 12 bytes, zero-fills unused slots, and hashes all 16 slots with Keccak-256. Both requests below admit people born in 1985, yet their `condition_set` values differ.

| Comparison | Range | First 12 hex digits |
|---|---|---|
| Four-digit year | `1985` | `dbcf096b4e6b` |
| Eight-digit date | `19850101` to `19851231` | `b45be1b97a7e` |

A verifier that tries to rebuild the condition from the label “born in 1985” can reject a valid response. The service should retain the original condition array and recompute the commitment from that array.

### Handling a change of address

The residence circuit supports administrative areas, legal neighborhoods, apartment complexes, and individual buildings within a complex. It excludes apartment unit numbers. A request can name up to 16 areas at the same level of detail. A proof for a list containing Seoul, Incheon, and Gyeonggi Province does not disclose which of the three matched.

After a move, the updated address may arrive in a separate credential. Its ID and issuer key can differ from those of the original ID card. Requiring the same credential ID and issuer key, as we do for name and date of birth, would reject that case. The circuit verifies the signatures and status statements separately and checks that the holder DIDs match.

The app gives an address update precedence over the original address. The circuit checks the submitted address, its signature and status, and the requested area. It cannot independently establish that this is the latest among several address records.

[Birth-date conditions](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/sdk/src/conditions.ts) · [Address selection](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/app/src/services/submission.ts)

## 4. When should a service recognize a returning user?

A one-time benefit and an age check at a checkout call for different policies. KProof lets a service choose the context for recognizing repeat participation through a string called `scope`.

The circuit derives two identifiers, called nullifiers. One uses the signed name and date of birth. The other uses the holder DID. Omitting fixed-length padding, the computation is

$$
S=H(\mathrm{scope})
$$

$$
N_1=H(H(D_1 \parallel \mathrm{Name} \parallel \mathrm{Birth}) \parallel S)
$$

$$
N_2=H(H(D_2 \parallel \mathrm{HolderDID}) \parallel S)
$$

Here $H$ is Keccak-256, and $D_1$ and $D_2$ are distinct fixed labels. The circuit recomputes both values from signed data and checks them against the public inputs. Neither computation takes CI or a resident registration number as a direct input.

We compared the public inputs of the three published sample proofs. All used the same synthetic holder and the same scope, `openstoa:login:v1`. The name-and-birth nullifier was identical across the three proofs, as was the holder nullifier. **Switching circuits does not separate records that share a scope.**

For a one-claim-per-event policy, a service can keep one scope per event and record which values it has already accepted. In the [age-restricted checkout demo](https://github.com/masselabs/kproof/tree/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/demo), each purchase request instead uses a fresh `kproof-demo:cu:checkout:<uuid>` scope. This prevents the same pair of identifiers from recurring across checkouts for the same holder. The receipt is illustrative and no funds move.

Two services that reuse a scope can link records. People can also share a name and date of birth, and the persistence of a DID across reissuance depends on issuer policy. Identifiers derived from predictable attributes warrant additional protection. These two values alone cannot guarantee either one-person uniqueness or unlinkability across services.

Masse Labs is exploring [distributed OPRFs with TACEO](https://core.taceo.io/articles/partner-masse-labs/) in a separate project, ZKProofport. The KProof circuits covered here use the two computations above.

[Mobile input construction](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/app/src/domain/mdlInputs.ts) · [Sample proofs and public inputs](https://github.com/masselabs/kproof/tree/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/sdk/fixtures)

## 5. Verifying a phone-generated proof on the web and in the EVM

### Proving on the phone

The React Native app calls a Rust prover through Mopro and UniFFI. We wrote the circuits in Noir and used Nargo 1.0.0 with Barretenberg 6.0.0. The mobile prover runs in low-memory mode and generates UltraHonk proofs with the Keccak transcript expected by the Solidity verifier.

For the phone, the web SDK, and the contract to agree on a proof, the compiled circuit, prover, and verification key must be compatible. We pinned the toolchain versions in one file and adapted the mobile copy of `noir-rs` to those versions.

The app ships with the compiled circuits, verification keys, and structured reference strings (SRS) used during proving. It checks the SHA-256 digest of each file. The possession and age circuits use byte-identical reference strings, so the app packages one copy for both. Proving requires no per-request download of these files. Refreshing a status statement and exchanging requests and responses still require connectivity.

The phone verifies each proof locally before sending it. Only after that check passes does the app separate the proof from the public inputs and send both to the relay.

[Toolchain](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/circuits/toolchain.env) · [Mopro adapter](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/app/src/services/moproAdapter.ts) · [Bundled files](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/app/src/config/circuitFiles.json)

### Making the eligibility decision

This browser example builds a request for customers aged 19 or older with a fresh scope for each checkout.

```typescript
import { ageAtLeast, buildInputs } from '@kproof/sdk';

const inputs = buildInputs('mdl_kr_age', {
  scope: `checkout:${crypto.randomUUID()}`,
  label: 'Age 19 or older',
  conditions: ageAtLeast(19, new Date())
});
```

When an answer arrives, the service checks the circuit, public input layout, scope, eligibility conditions, status signing key, and proof date. The SDK uses the calendar date in Korea and also accepts the preceding and following days to accommodate requests spanning midnight and differences between device clocks. This check is separate from the circuit’s check of the status statement’s validity window.

| Path | SDK calls | What the service checks |
|---|---|---|
| Off-chain | `checkAnswer` and `verifyOffChain` | Match the answer to the request, then verify the proof in a browser or on a server using the bundled verification key. Both checks must pass. |
| EVM | `verifyAnswer` | Check the request and public inputs, call the circuit’s Solidity verifier, and combine the results. |

The SDK uses `eth_call` on GIWA Sepolia, chain ID 91342. The RPC provider receives the proof and public inputs. This call does not submit a transaction or record the proof on the blockchain.

Consider the [integration test](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/sdk/e2e/verifier.e2e.test.ts) from the opening example. The test sets the verifier’s clock to the synthetic proof’s reference date. The deployed contract accepts the proof and the date check passes. The SDK flags two failures, `scope` and `status_key`. The contract checks that the circuit holds under the supplied public inputs. The service determines which scope and key it will trust.

A contract that directly grants access or releases funds must enforce the corresponding request and trust policy itself.

[SDK answer checks](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/sdk/src/verify.ts) · [Off-chain verification](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/sdk/src/offchain.ts) · [Both paths in the web demo](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/demo/src/verification.ts)

## 6. Measurements and test results

### Proof size and mobile reference data

We compared the [circuit build log](https://github.com/masselabs/kproof/actions/runs/51590575564) with the [SDK’s binary fixtures](https://github.com/masselabs/kproof/tree/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/sdk/fixtures). Circuit size comes from the verification key. SRS size refers to the reference file used for proving.

| Measurement | Possession v6 | Age v9 | Residence v8 |
|---|---:|---:|---:|
| Circuit size | $2^{19}$ | $2^{19}$ | $2^{20}$ |
| SRS size | ≈32 MiB | ≈32 MiB | ≈64 MiB |
| Proof | 9,920 B | 9,920 B | 10,304 B |
| Public input words | 131 | 130 | 130 |
| Public inputs | 4,192 B | 4,160 B | 4,160 B |
| **Proof and public inputs** | **14,112 B** | **14,080 B** | **14,464 B** |
| Verification key | 1,888 B | 1,888 B | 1,888 B |

The residence circuit additionally verifies the signed address and its status statement and parses the address. Its circuit size is twice that of the age circuit, yet the combined proof and public inputs in the fixture grew by only 384 bytes, about 2.7%. Proof size alone says little about the time or memory a phone needs to produce it.

Totals are the sizes of the two raw binary files. They exclude hexadecimal encoding, JSON, HTTP headers, and contract ABI encoding. The totals also exclude the SRS and verification key.

### Consistency across the app, SDK, and contracts

For all three circuits, the verification key in the repository matched the SHA-256 digest in the app manifest and was byte-for-byte identical to the key embedded in the SDK. The number of public input words in each fixture matched the SDK layout. We also matched the Solidity source digests and the SDK’s verifier addresses to the deployment records.

| Verifier | GIWA Sepolia address | Deployment block |
|---|---|---:|
| Possession v6 | [0xd51e…1c42](https://sepolia-explorer.giwa.io/address/0xd51e1532e64b05c8ec73b8063fd7761c5bbd1c42) | 44,772,326 |
| Age v9 | [0x07fb…1446](https://sepolia-explorer.giwa.io/address/0x07fbd7ec04a30e52bcf63d7beb89af7248e21446) | 44,772,330 |
| Residence v8 | [0xf9be…9a50](https://sepolia-explorer.giwa.io/address/0xf9be72dbf5de34adc8c5b84cdc04b97f01e39a50) | 44,772,336 |

All three [deployment records](https://github.com/masselabs/kproof/tree/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/circuits/deployments/giwa-sepolia) point to the same [circuit build commit](https://github.com/masselabs/kproof/commit/4f75784d125dce47d52e891a59693e8c9d3fe64d).

### Automated tests

The [December 24, 2026 GitHub Actions run](https://github.com/masselabs/kproof/actions/runs/51608087354) recorded 480 passing SDK tests, 10 passing tests in the suite covering the deployed verifiers, and 190 passing web demo tests. All three verifiers accepted their respective fixtures. They rejected proofs with a changed public input, and the residence verifier rejected the age proof.

These 680 tests cover software behavior. They do not represent 680 interactions with government-issued IDs on physical phones. The measurements here do not cover per-device proving time, peak memory, or live payment transactions.

## 7. Who learns what?

| Participant | Information processed |
|---|---|
| KProof app | Original credential, signed entries, phone identity result, and circuit inputs |
| KProof server (import) | Signed import request, one-time public key, and wrapped content key |
| Status service | Credential ID, issuer DID, and credential status |
| Phone identity service | Personal data required for verification, including temporarily processed CI |
| Relay | Proof request, response status, proof, and public inputs |
| Relying service | Requested conditions, proof, public inputs, and verification results |
| RPC provider during EVM verification | Proof and public inputs in the verifier call |

The public inputs omit the raw name, date of birth, full address, resident registration number, CI, and holder DID. They include the scope hash, two nullifiers, the circuit-specific condition commitment or possession fields, proof date, and hash of the status signing key.

The question itself determines how much the answer reveals. The same circuit can prove that someone lives in the Seoul metropolitan area or in one specific building in an apartment complex. The second answer is much more revealing. A series of progressively narrower age checks raises a similar concern.

Two decisions therefore belong at the start of an integration. What is the least specific condition that lets the service make its decision? Does the service need to recognize the same person on a later request?

## 8. Reproducing the results without a Korean Mobile ID

The repository includes real proofs generated from synthetic credentials and test signing keys. The age fixture uses a 1985 birth-year range, and the residence fixture uses Gyeonggi Province. Their reference date is December 10, 2026. They were not issued under the production status key or for today’s date, so application-level acceptance can differ from circuit verification.

With Node.js 24, check out the revision covered by this report.

```bash
git clone https://github.com/masselabs/kproof.git
cd kproof
git checkout 20c34364cbcd0d865c4e8a93f34371eecd7d78ff
npm ci
npm run build --workspace sdk
```

The first command below runs SDK tests, including request checks and off-chain verification. The second connects to GIWA Sepolia over RPC and calls the deployed contracts. No personal blockchain account or gas payment is required.

```bash
npm test --workspace sdk
npm run test:e2e --workspace sdk
```

To build and exercise the age circuit with synthetic data, run the following from the repository root.

```bash
./circuits/scripts/install-toolchain.sh
./circuits/scripts/build.sh mdl/kr-age
```

The [synthetic data generator](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/circuits/mdl/scripts/gen.mjs) and [age circuit cases](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/circuits/mdl/kr-age/scripts/post-build.sh) cover boundaries, combined conditions, issuer signatures, credential status, and nullifiers. The [shared test harness](https://github.com/masselabs/kproof/blob/20c34364cbcd0d865c4e8a93f34371eecd7d78ff/circuits/mdl/scripts/acceptance.sh) also checks whether each expected rejection occurred at the intended assertion.

These experiments exercise the public circuits and verifiers. Importing an ID from the official app, completing phone identity verification, and proving on a physical device require a separate test setup.

## 9. Open questions

Two design choices let services verify the same proof across environments. The circuit computes eligibility over the bytes the issuer signed, and the web and EVM verifiers consume the same proof format. Five questions remain for further work.

- **Credential updates.** How quickly can a verifier reflect issuer key changes, suspended credentials, and changes of address while reducing what the status service learns about a holder’s activity?
- **Mobile performance.** How do first-run and repeated proving times and peak memory vary across iOS and Android devices for the same circuit?
- **Repeat participation.** How should services assign scopes and derive identifiers to detect repeat claims within one service while limiting linkage between services?
- **Interoperability.** How much of the request and verification interface can other national ID systems share if each issuer retains its own signature format and update rules?
- **Proof system migration.** How can the circuits, mobile prover, and verifiers move to a new proof system while services keep the same request and verification interface?

The [public repository](https://github.com/masselabs/kproof) includes the app, circuits, mobile proving library, SDK, and demo. The public code is available under the MIT license. The server implementation for Mobile ID integration and request relay is maintained in a separate private repository.
