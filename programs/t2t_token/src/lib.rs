pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use error::*;
pub use instructions::*;
pub use state::*;

declare_id!("5toVKikujs4gLWcsBKmci3qjUu7khKkhPsKsPHsyf9Wx");

#[program]
pub mod t2t_token {
    use super::*;

    /// Initialize global T2T program configuration, PDA-controlled CODA/T2T SPL Mint,
    /// and platform treasury token account.
    pub fn initialize_config(
        ctx: Context<InitializeConfig>,
        reward_signer: Pubkey,
        points_per_token: u64,
    ) -> Result<()> {
        instructions::initialize_config::handle_initialize_config(
            ctx,
            reward_signer,
            points_per_token,
        )
    }

    /// Update admin, authorized reward signer, points conversion rate, or pause flag.
    pub fn update_config(
        ctx: Context<UpdateConfig>,
        new_admin: Option<Pubkey>,
        new_reward_signer: Option<Pubkey>,
        new_points_per_token: Option<u64>,
        paused: Option<bool>,
    ) -> Result<()> {
        instructions::update_config::handle_update_config(
            ctx,
            new_admin,
            new_reward_signer,
            new_points_per_token,
            paused,
        )
    }

    /// Register a new company recycling campaign / batch on-chain.
    pub fn initialize_campaign(
        ctx: Context<InitializeCampaign>,
        campaign_id: [u8; 32],
        name: String,
        default_reward_amount: u64,
        max_total_rewards: u64,
    ) -> Result<()> {
        instructions::initialize_campaign::handle_initialize_campaign(
            ctx,
            campaign_id,
            name,
            default_reward_amount,
            max_total_rewards,
        )
    }

    /// Enable or disable an existing recycling campaign, or adjust its reward limits.
    pub fn set_campaign_status(
        ctx: Context<SetCampaignStatus>,
        is_active: bool,
        new_max_total_rewards: Option<u64>,
        new_default_reward_amount: Option<u64>,
    ) -> Result<()> {
        instructions::set_campaign_status::handle_set_campaign_status(
            ctx,
            is_active,
            new_max_total_rewards,
            new_default_reward_amount,
        )
    }

    /// Authorize a verified recycling claim, record a unique ClaimReceipt PDA,
    /// and mint CODA/T2T SPL tokens to the recipient's Associated Token Account
    /// via the program-controlled mint_authority PDA.
    pub fn claim_reward(
        ctx: Context<ClaimReward>,
        claim_id: [u8; 32],
        amount: u64,
    ) -> Result<()> {
        instructions::claim_reward::handle_claim_reward(ctx, claim_id, amount)
    }

    /// Burn CODA/T2T SPL tokens from a token holder's account.
    pub fn burn_tokens(ctx: Context<BurnTokens>, amount: u64) -> Result<()> {
        instructions::burn_tokens::handle_burn_tokens(ctx, amount)
    }

    /// Attach Metaplex Token Metadata (name, symbol, uri) to the T2T SPL Mint
    /// using the program-controlled mint_authority PDA.
    pub fn create_token_metadata(
        ctx: Context<CreateTokenMetadata>,
        name: String,
        symbol: String,
        uri: String,
    ) -> Result<()> {
        instructions::create_token_metadata::handle_create_token_metadata(ctx, name, symbol, uri)
    }
}

