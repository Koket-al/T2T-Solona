pub const CONFIG_SEED: &[u8] = b"config";
pub const MINT_SEED: &[u8] = b"t2t_mint";
pub const MINT_AUTHORITY_SEED: &[u8] = b"mint_authority";
pub const CAMPAIGN_SEED: &[u8] = b"campaign";
pub const CLAIM_RECEIPT_SEED: &[u8] = b"claim_receipt";

/// Solana SPL Token uses 64-bit unsigned amounts (u64::MAX ~= 18.44e18).
/// Using 9 decimals (Solana standard) supports >18.44 billion T2T/CODA tokens
/// without overflowing u64, while preserving the 100 points = 1 token economy.
pub const TOKEN_DECIMALS: u8 = 9;
pub const DEFAULT_POINTS_PER_TOKEN: u64 = 100;
pub const MAX_CAMPAIGN_NAME_LEN: usize = 64;

