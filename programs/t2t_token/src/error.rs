use anchor_lang::prelude::*;

#[error_code]
pub enum T2TError {
    #[msg("Only the program administrator can perform this action.")]
    UnauthorizedAdmin,

    #[msg("Signer is not an authorized T2T reward distributor.")]
    UnauthorizedSigner,

    #[msg("The T2T reward program is currently paused.")]
    ProgramPaused,

    #[msg("This recycling campaign is currently inactive.")]
    CampaignInactive,

    #[msg("Campaign reward cap has been exceeded.")]
    CampaignCapExceeded,

    #[msg("Provided authority public key is invalid.")]
    InvalidAuthority,

    #[msg("Provided token mint does not match the program CODA/T2T mint.")]
    InvalidMint,

    #[msg("Provided recipient public key is invalid.")]
    InvalidRecipient,

    #[msg("Token amount must be greater than zero.")]
    InvalidAmount,

    #[msg("Points per token conversion rate must be greater than zero.")]
    InvalidPointsRate,

    #[msg("Campaign name must be non-empty and at most 64 characters.")]
    InvalidCampaignName,

    #[msg("Claim identifier must be a non-zero 32-byte cryptographic hash.")]
    InvalidClaimId,

    #[msg("Campaign identifier must be a non-zero 32-byte hash.")]
    InvalidCampaignId,

    #[msg("Insufficient token balance for burn.")]
    InsufficientBalance,

    #[msg("Arithmetic overflow occurred.")]
    MathOverflow,
}

