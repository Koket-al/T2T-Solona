import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import anchor from "@anchor-lang/core";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createMint,
  getAccount,
  getAssociatedTokenAddressSync,
  getMint,
  mintTo,
} from "@solana/spl-token";

const { AnchorProvider, BN, Program, Wallet } = anchor;

const idlPath = path.resolve(process.cwd(), "target/idl/t2t_token.json");
const idl = JSON.parse(fs.readFileSync(idlPath, "utf8"));

const sha256Bytes = (value) => Array.from(crypto.createHash("sha256").update(value).digest());

const DECIMALS = 9;
const ONE_TOKEN = 1_000_000_000n;

async function airdrop(connection, pubkey, sol = 5) {
  const sig = await connection.requestAirdrop(pubkey, sol * LAMPORTS_PER_SOL);
  const latest = await connection.getLatestBlockhash();
  await connection.confirmTransaction({ signature: sig, ...latest }, "confirmed");
}

function loadProvider() {
  const url = process.env.ANCHOR_PROVIDER_URL || "http://127.0.0.1:8899";
  const walletPath = (process.env.ANCHOR_WALLET || `${process.env.HOME}/.config/solana/id.json`).replace(
    /^~/,
    process.env.HOME
  );
  const secret = JSON.parse(fs.readFileSync(walletPath, "utf8"));
  const payer = Keypair.fromSecretKey(Uint8Array.from(secret));
  const connection = new Connection(url, "confirmed");
  return new AnchorProvider(connection, new Wallet(payer), {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
}

test("t2t_token Anchor program full lifecycle & security checks", async (t) => {
  const provider = loadProvider();
  anchor.setProvider(provider);
  const program = new Program(idl, provider);
  const connection = provider.connection;
  const admin = provider.wallet.payer;

  // Separate operational keys so admin != rewardSigner != customer != attacker
  const rewardSigner = Keypair.generate();
  const customer = Keypair.generate();
  const secondCustomer = Keypair.generate();
  const unauthorized = Keypair.generate();

  await Promise.all([
    airdrop(connection, admin.publicKey, 5),
    airdrop(connection, rewardSigner.publicKey, 5),
    airdrop(connection, customer.publicKey, 2),
    airdrop(connection, unauthorized.publicKey, 2),
  ]);

  const [configPda] = PublicKey.findProgramAddressSync([Buffer.from("config")], program.programId);
  const [mintAuthorityPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("mint_authority")],
    program.programId
  );
  const [mintPda] = PublicKey.findProgramAddressSync([Buffer.from("t2t_mint")], program.programId);
  const treasuryAta = getAssociatedTokenAddressSync(mintPda, configPda, true);

  const campaignIdStr = "T2T-HACKATHON-CAMPAIGN-2026";
  const campaignId = sha256Bytes(campaignIdStr);
  const [campaignPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("campaign"), Buffer.from(campaignId)],
    program.programId
  );

  const firstClaimId = sha256Bytes("t2t-claim:CAP-DEMO-0001");
  const [firstReceiptPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("claim_receipt"), campaignPda.toBuffer(), Buffer.from(firstClaimId)],
    program.programId
  );
  const customerAta = getAssociatedTokenAddressSync(mintPda, customer.publicKey);

  await t.test("1. Configuration initialization", async () => {
    await program.methods
      .initializeConfig(rewardSigner.publicKey, new BN(100))
      .accounts({
        admin: admin.publicKey,
        config: configPda,
        mintAuthority: mintAuthorityPda,
        mint: mintPda,
        treasuryTokenAccount: treasuryAta,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    const cfg = await program.account.programConfig.fetch(configPda);
    assert.equal(cfg.admin.toBase58(), admin.publicKey.toBase58());
    assert.equal(cfg.rewardSigner.toBase58(), rewardSigner.publicKey.toBase58());
    assert.equal(cfg.mint.toBase58(), mintPda.toBase58());
    assert.equal(cfg.treasuryTokenAccount.toBase58(), treasuryAta.toBase58());
    assert.equal(cfg.decimals, DECIMALS);
    assert.equal(cfg.pointsPerToken.toNumber(), 100);
    assert.equal(cfg.paused, false);
    assert.equal(cfg.totalMinted.toString(), "0");
  });

  await t.test("2. Campaign initialization", async () => {
    const defaultReward = new BN(ONE_TOKEN.toString()); // 1 T2T (CODA)
    const maxTotal = new BN((5n * ONE_TOKEN).toString()); // 5 T2T campaign cap

    await program.methods
      .initializeCampaign(campaignId, "Dev3pack Bottle Recycling 2026", defaultReward, maxTotal)
      .accounts({
        authority: admin.publicKey,
        config: configPda,
        campaign: campaignPda,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    const campaign = await program.account.campaign.fetch(campaignPda);
    assert.deepEqual(Array.from(campaign.campaignId), campaignId);
    assert.equal(campaign.name, "Dev3pack Bottle Recycling 2026");
    assert.equal(campaign.isActive, true);
    assert.equal(campaign.defaultRewardAmount.toString(), ONE_TOKEN.toString());
    assert.equal(campaign.maxTotalRewards.toString(), (5n * ONE_TOKEN).toString());
    assert.equal(campaign.totalClaims.toNumber(), 0);
    assert.equal(campaign.totalTokensDistributed.toString(), "0");
  });

  await t.test("3-5. Valid reward claim, correct CODA amount, and correct recipient", async () => {
    const rewardAmount = new BN(ONE_TOKEN.toString()); // 1.0 CODA/T2T

    await program.methods
      .claimReward(firstClaimId, rewardAmount)
      .accounts({
        rewardSigner: rewardSigner.publicKey,
        config: configPda,
        campaign: campaignPda,
        mint: mintPda,
        mintAuthority: mintAuthorityPda,
        recipient: customer.publicKey,
        recipientTokenAccount: customerAta,
        claimReceipt: firstReceiptPda,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([rewardSigner])
      .rpc();

    const tokenAcct = await getAccount(connection, customerAta);
    assert.equal(tokenAcct.amount, ONE_TOKEN);
    assert.equal(tokenAcct.owner.toBase58(), customer.publicKey.toBase58());
    assert.equal(tokenAcct.mint.toBase58(), mintPda.toBase58());

    const receipt = await program.account.claimReceipt.fetch(firstReceiptPda);
    assert.deepEqual(Array.from(receipt.claimId), firstClaimId);
    assert.equal(receipt.campaign.toBase58(), campaignPda.toBase58());
    assert.equal(receipt.recipient.toBase58(), customer.publicKey.toBase58());
    assert.equal(receipt.amount.toString(), ONE_TOKEN.toString());

    const campaign = await program.account.campaign.fetch(campaignPda);
    assert.equal(campaign.totalClaims.toNumber(), 1);
    assert.equal(campaign.totalTokensDistributed.toString(), ONE_TOKEN.toString());

    const cfg = await program.account.programConfig.fetch(configPda);
    assert.equal(cfg.totalMinted.toString(), ONE_TOKEN.toString());
  });

  await t.test("6. PDA mint authority cannot be bypassed directly", async () => {
    const mintInfo = await getMint(connection, mintPda);
    assert.equal(mintInfo.decimals, DECIMALS);
    assert.equal(mintInfo.mintAuthority?.toBase58(), mintAuthorityPda.toBase58());

    // Direct minting signed by admin or rewardSigner (bypassing PDA) must fail
    await assert.rejects(
      () => mintTo(connection, admin, mintPda, customerAta, admin, 1_000_000_000n),
      /owner does not match|Signature verification failed|0x4/i
    );
    await assert.rejects(
      () => mintTo(connection, rewardSigner, mintPda, customerAta, rewardSigner, 1_000_000_000n),
      /owner does not match|Signature verification failed|0x4/i
    );
  });

  await t.test("7. Unauthorized reward signer rejection", async () => {
    const claimId = sha256Bytes("t2t-claim:UNAUTH-0002");
    const [receiptPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("claim_receipt"), campaignPda.toBuffer(), Buffer.from(claimId)],
      program.programId
    );

    await assert.rejects(
      () =>
        program.methods
          .claimReward(claimId, new BN(ONE_TOKEN.toString()))
          .accounts({
            rewardSigner: unauthorized.publicKey,
            config: configPda,
            campaign: campaignPda,
            mint: mintPda,
            mintAuthority: mintAuthorityPda,
            recipient: customer.publicKey,
            recipientTokenAccount: customerAta,
            claimReceipt: receiptPda,
            tokenProgram: TOKEN_PROGRAM_ID,
            associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .signers([unauthorized])
          .rpc(),
      /UnauthorizedSigner|not an authorized T2T reward distributor/i
    );
  });

  await t.test("8. Duplicate claim rejection (same campaign + claim_id)", async () => {
    const secondCustomerAta = getAssociatedTokenAddressSync(mintPda, secondCustomer.publicKey);

    await assert.rejects(
      () =>
        program.methods
          .claimReward(firstClaimId, new BN(ONE_TOKEN.toString()))
          .accounts({
            rewardSigner: rewardSigner.publicKey,
            config: configPda,
            campaign: campaignPda,
            mint: mintPda,
            mintAuthority: mintAuthorityPda,
            recipient: secondCustomer.publicKey,
            recipientTokenAccount: secondCustomerAta,
            claimReceipt: firstReceiptPda,
            tokenProgram: TOKEN_PROGRAM_ID,
            associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .signers([rewardSigner])
          .rpc(),
      /already in use|0x0/i
    );
  });

  await t.test("9. Inactive campaign rejection and re-activation", async () => {
    await program.methods
      .setCampaignStatus(false, null, null)
      .accounts({
        authority: admin.publicKey,
        config: configPda,
        campaign: campaignPda,
      })
      .rpc();

    const claimId = sha256Bytes("t2t-claim:INACTIVE-0003");
    const [receiptPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("claim_receipt"), campaignPda.toBuffer(), Buffer.from(claimId)],
      program.programId
    );

    await assert.rejects(
      () =>
        program.methods
          .claimReward(claimId, new BN(ONE_TOKEN.toString()))
          .accounts({
            rewardSigner: rewardSigner.publicKey,
            config: configPda,
            campaign: campaignPda,
            mint: mintPda,
            mintAuthority: mintAuthorityPda,
            recipient: customer.publicKey,
            recipientTokenAccount: customerAta,
            claimReceipt: receiptPda,
            tokenProgram: TOKEN_PROGRAM_ID,
            associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .signers([rewardSigner])
          .rpc(),
      /CampaignInactive|currently inactive/i
    );

    // Re-enable and claim succeeds (e.g. 0.2 T2T for Smart Bin 20 points)
    await program.methods
      .setCampaignStatus(true, null, null)
      .accounts({
        authority: admin.publicKey,
        config: configPda,
        campaign: campaignPda,
      })
      .rpc();

    await program.methods
      .claimReward(claimId, new BN("200000000")) // 0.2 T2T
      .accounts({
        rewardSigner: rewardSigner.publicKey,
        config: configPda,
        campaign: campaignPda,
        mint: mintPda,
        mintAuthority: mintAuthorityPda,
        recipient: customer.publicKey,
        recipientTokenAccount: customerAta,
        claimReceipt: receiptPda,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([rewardSigner])
      .rpc();

    const tokenAcct = await getAccount(connection, customerAta);
    assert.equal(tokenAcct.amount, 1_200_000_000n);
  });

  await t.test("10. Invalid account or mint rejection & cap/burn checks", async () => {
    const fakeMint = await createMint(connection, admin, admin.publicKey, null, DECIMALS);
    const fakeAta = getAssociatedTokenAddressSync(fakeMint, customer.publicKey);
    const claimId = sha256Bytes("t2t-claim:BADMINT-0004");
    const [receiptPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("claim_receipt"), campaignPda.toBuffer(), Buffer.from(claimId)],
      program.programId
    );

    await assert.rejects(
      () =>
        program.methods
          .claimReward(claimId, new BN(ONE_TOKEN.toString()))
          .accounts({
            rewardSigner: rewardSigner.publicKey,
            config: configPda,
            campaign: campaignPda,
            mint: fakeMint,
            mintAuthority: mintAuthorityPda,
            recipient: customer.publicKey,
            recipientTokenAccount: fakeAta,
            claimReceipt: receiptPda,
            tokenProgram: TOKEN_PROGRAM_ID,
            associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .signers([rewardSigner])
          .rpc(),
      /InvalidMint|ConstraintSeeds|ConstraintAddress/i
    );

    // Campaign cap exceeded (cap = 5 T2T, already distributed 1.2 T2T -> 4 T2T fails)
    const capClaimId = sha256Bytes("t2t-claim:OVERCAP-0005");
    const [capReceiptPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("claim_receipt"), campaignPda.toBuffer(), Buffer.from(capClaimId)],
      program.programId
    );
    await assert.rejects(
      () =>
        program.methods
          .claimReward(capClaimId, new BN((4n * ONE_TOKEN).toString()))
          .accounts({
            rewardSigner: rewardSigner.publicKey,
            config: configPda,
            campaign: campaignPda,
            mint: mintPda,
            mintAuthority: mintAuthorityPda,
            recipient: customer.publicKey,
            recipientTokenAccount: customerAta,
            claimReceipt: capReceiptPda,
            tokenProgram: TOKEN_PROGRAM_ID,
            associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .signers([rewardSigner])
          .rpc(),
      /CampaignCapExceeded|cap has been exceeded/i
    );

    // Holder burns 0.2 T2T (verifies burnTokens instruction)
    await program.methods
      .burnTokens(new BN("200000000"))
      .accounts({
        authority: customer.publicKey,
        config: configPda,
        mint: mintPda,
        tokenAccount: customerAta,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([customer])
      .rpc();

    const afterBurnAcct = await getAccount(connection, customerAta);
    assert.equal(afterBurnAcct.amount, ONE_TOKEN);
    const cfg = await program.account.programConfig.fetch(configPda);
    assert.equal(cfg.totalBurned.toString(), "200000000");
  });
});

