# Vana builder owner migration request

Use this public, secret-free message with the official Vana builder support channel:

> Subject: Moksha pending builder migration — separate creator owner and operational grantee
>
> Application: Sovereign Lens
>
> Canonical app URL: https://sovereign-lens-moksha-thunkybin.vercel.app
>
> Public repository: https://github.com/ThunkyBin/sovereign-lens-vana
>
> Creator/project-owner wallet: `0x078C759c7ca71F9b402f6A8344a03100341fA188`
>
> Current pending operational builder: `0x69009c27C2e3a5B2fc4236120243dD2B1412ca75`
> Gateway builder ID: `0x526bd1d26083a78603558aee185dea248caeb34787aa542fbba10c736820e277`
>
> The Gateway record remains pending with `chainBlockHeight=null`, and the Moksha `DataPortabilityGrantees` lookup returns no record. The pending payload uses the operational builder as both owner and grantee.
>
> We want a safe mapping in which the creator wallet is `owner` and a newly generated low-balance signer is `granteeAddress`. The creator will sign only the exact payload in Rabby; no creator private key will be exported or stored. Please confirm the supported maintainer/Gateway flow and whether the current pending record should be cancelled or migrated before we create the new signer.
>
> Public EIP-191 creator proof: https://sovereign-lens-moksha-thunkybin.vercel.app/creator-proof.json

Do not attach environment files, private keys, seed phrases, database URLs, or screenshots containing secrets.
