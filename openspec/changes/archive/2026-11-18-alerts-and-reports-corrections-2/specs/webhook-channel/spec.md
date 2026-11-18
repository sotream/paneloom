## MODIFIED Requirements

### Requirement: Every resolved address is vetted, and the connection is pinned

At each attempt the sender SHALL resolve the host once (all A and AAAA records) and SHALL refuse the delivery as `blocked` (`address_blocked`) if the answer is empty or **any** address is not allowed. An address is not allowed when it lies in: `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`, `127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.0.0.0/24`, `192.0.2.0/24`, `192.88.99.0/24`, `192.168.0.0/16`, `198.18.0.0/15`, `198.51.100.0/24`, `203.0.113.0/24`, `224.0.0.0/4`, `240.0.0.0/4` (which includes `255.255.255.255`); or `::/128`, `::1/128`, `::/96`, `64:ff9b::/96`, `64:ff9b:1::/48`, `100::/64`, `2001::/32` (Teredo), `2001:db8::/32`, `2002::/16` (6to4), `fc00::/7`, `fe80::/10`, `fec0::/10`, `ff00::/8`; or is one of the metadata addresses `169.254.169.254`, `fd00:ec2::254`, `100.100.100.200`. An IPv4-mapped IPv6 address (`::ffff:a.b.c.d`) SHALL be judged as the IPv4 address inside it. `WEBHOOK_ALLOWED_NETWORKS` (a comma list of CIDRs and addresses, parsed as `TRUST_PROXY` is) MAY allow addresses that lie in the private ranges (`10/8`, `172.16/12`, `192.168/16`, `fc00::/7`) or loopback (`127/8`, `::1`) only; an entry that does not lie wholly inside one of those ranges is a configuration error, and so is an entry that holds a metadata address (`169.254.169.254`, `fd00:ec2::254`, `100.100.100.200`) even when it lies inside one of those ranges (`fc00::/7` and `fd00::/8` hold `fd00:ec2::254`), so a link-local, metadata, multicast, unspecified or transition address can never be allowed; an operator who needs an internal receiver in `fc00::/7` lists the narrower range that holds it (`fd12:3456::/32`). The TCP connection SHALL be made to a vetted address of the answer (the others in order if it fails to connect), never by name again; the TLS server name, the `Host` header and the certificate check SHALL use the allowlisted host name; the TLS version SHALL be 1.2 or newer and the certificate verified against the system roots. The sender SHALL NOT keep a connection between attempts and SHALL NOT use a proxy.

#### Scenario: The deny list

- **GIVEN** a resolver stub that answers, for the allowlisted name, each of: `10.1.2.3`; `127.0.0.1`; `169.254.169.254`; `100.100.100.200`; `100.64.0.1`; `192.168.0.9`; `0.0.0.0`; `::1`; `::ffff:127.0.0.1`; `::ffff:a9fe:a9fe`; `fd00:ec2::254`; `fe80::1`; `fc00::1`; `64:ff9b::7f00:1`; `2002:7f00:1::`; and `93.184.216.34`
- **WHEN** a delivery is tried for each
- **THEN** the first fifteen are `blocked` with `address_blocked` and no connection is opened; the last connects

#### Scenario: One bad address among good ones

- **GIVEN** a name that resolves to `93.184.216.34` and `10.0.0.5`
- **WHEN** a delivery is tried
- **THEN** it is `blocked`, and no connection is opened to either address

#### Scenario: DNS rebinding

- **GIVEN** a resolver that answers `93.184.216.34` to the first query for the name and `127.0.0.1` to the second, and a loopback server standing in for the public one
- **WHEN** a delivery is tried
- **THEN** the sender resolves once, connects to `93.184.216.34` (never to loopback), and the loopback server receives no request; and when the first answer is already private, the delivery is `blocked`

#### Scenario: Re-checked at send time

- **GIVEN** a destination saved while its name resolved to a public address, and later the name resolves to `10.0.0.5`
- **WHEN** a delivery is tried
- **THEN** it is `blocked` with `address_blocked`

#### Scenario: An internal receiver by opt-in

- **GIVEN** `WEBHOOK_ALLOWED_NETWORKS=10.20.0.0/16` and a name that resolves to `10.20.1.5`, and then to `10.30.1.5`, and then to `169.254.169.254`
- **WHEN** deliveries are tried
- **THEN** the first connects, the second and third are `blocked`; and `WEBHOOK_ALLOWED_NETWORKS=169.254.0.0/16`, `=0.0.0.0/0`, `=fc00::/7` (it holds a metadata address) or `=fd00::/8` is a configuration error, while `=fd12:3456::/32` is accepted

#### Scenario: The certificate is for the allowlisted name

- **GIVEN** a server at a vetted address that presents a certificate for another name
- **WHEN** a delivery is tried
- **THEN** it fails with class `tls` and is final
