import { createHash, createSign, generateKeyPairSync, randomBytes } from "node:crypto";

/** A passkey device in software, so tests can sign real WebAuthn messages and also misbehave. */
export class SoftPasskey {
  readonly credentialId = randomBytes(16);
  counter = 0;
  userHandle = "";
  private readonly keys = generateKeyPairSync("ec", { namedCurve: "P-256" });

  constructor(
    private readonly origin: string,
    private readonly rpId: string
  ) {}

  private clientData(type: string, challenge: string, origin = this.origin): Buffer {
    return Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  }

  private authData(flags: number, attested = Buffer.alloc(0)): Buffer {
    const counter = Buffer.alloc(4);
    counter.writeUInt32BE(this.counter);
    return Buffer.concat([createHash("sha256").update(this.rpId).digest(), Buffer.from([flags]), counter, attested]);
  }

  register(options: { challenge: string; user: { id: string } }) {
    this.userHandle = options.user.id;
    const jwk = this.keys.publicKey.export({ format: "jwk" });
    const cose = Buffer.concat([
      Buffer.from("a5010203262001215820", "hex"),
      Buffer.from(jwk.x!, "base64url"),
      Buffer.from("225820", "hex"),
      Buffer.from(jwk.y!, "base64url"),
    ]);
    const attested = Buffer.concat([Buffer.alloc(16), Buffer.from([0, 16]), this.credentialId, cose]);
    const authData = this.authData(0x45, attested); // user present + verified + key included
    const attestationObject = Buffer.concat([
      Buffer.from("a363666d74646e6f6e656761747453746d74a0686175746844617461", "hex"),
      Buffer.from([0x58, authData.length]),
      authData,
    ]);
    return {
      ...this.envelope(),
      response: {
        clientDataJSON: this.clientData("webauthn.create", options.challenge).toString("base64url"),
        attestationObject: attestationObject.toString("base64url"),
        transports: ["internal"],
      },
    };
  }

  sign(options: { challenge: string }, tamper: { origin?: string; userVerified?: boolean; counter?: number } = {}) {
    this.counter = tamper.counter ?? this.counter + 1;
    const authData = this.authData(tamper.userVerified === false ? 0x01 : 0x05);
    const clientData = this.clientData("webauthn.get", options.challenge, tamper.origin);
    const signature = createSign("sha256")
      .update(Buffer.concat([authData, createHash("sha256").update(clientData).digest()]))
      .sign(this.keys.privateKey);
    return {
      ...this.envelope(),
      response: {
        clientDataJSON: clientData.toString("base64url"),
        authenticatorData: authData.toString("base64url"),
        signature: signature.toString("base64url"),
        userHandle: this.userHandle,
      },
    };
  }

  private envelope() {
    const id = this.credentialId.toString("base64url");
    return { id, rawId: id, type: "public-key" as const, clientExtensionResults: {}, authenticatorAttachment: "platform" as const };
  }
}
