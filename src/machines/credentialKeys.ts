/** The secure store's names for a computer's credentials, apart from `credentials.ts` so the early dial loads nothing else. */

export type CredentialKind =
  | 'password'
  | 'sshkey'
  | 'passphrase'
  | 'publickey'
  | 'tailcattoken'
  | 'apitoken'
  | 'apitokenexpires'
  | 'easyconnectaddresses'
  | 'ecsshkey'
  | 'ecpublickey'
  | 'before';

export function credentialKey(machineId: string, kind: CredentialKind): string {
  return `machine.${machineId}.${kind}`;
}
