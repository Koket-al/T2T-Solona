use anchor_lang::prelude::*;

use crate::constants::MAX_CAMPAIGN_NAME_LEN;

#[account]
#[derive(InitSpace)]
pub struct ProgramConfig {
    pub admin: Pubkey,
    pub reward_signer: Pubkey,
    pub mint: Pubkey,
    pub treasury_token_account: Pubkey,
    pub decimals: u8,
    pub points_per_token: u64,
    pub total_minted: u64,
    pub total_burned: u64,
    pub paused: bool,
    pub bump: u8,
    pub mint_bump: u8,
    pub mint_authority_bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Campaign {
    pub campaign_id: [u8; 32],
    pub authority: Pubkey,
    #[max_len(MAX_CAMPAIGN_NAME_LEN)]
    pub name: String,
    pub default_reward_amount: u64,
    pub max_total_rewards: u64,
    pub total_claims: u64,
    pub total_tokens_distributed: u64,
    pub is_active: bool,
    pub created_at: i64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct ClaimReceipt {
    pub claim_id: [u8; 32],
    pub campaign: Pubkey,
    pub recipient: Pubkey,
    pub amount: u64,
    pub claimed_at: i64,
    pub bump: u8,
}

#[event]
pub struct ProgramInitializedEvent {
    pub admin: Pubkey,
    pub reward_signer: Pubkey,
    pub mint: Pubkey,
    pub treasury_token_account: Pubkey,
    pub decimals: u8,
    pub points_per_token: u64,
}

#[event]
pub struct ConfigUpdatedEvent {
    pub admin: Pubkey,
    pub reward_signer: Pubkey,
    pub points_per_token: u64,
    pub paused: bool,
}

#[event]
pub struct CampaignInitializedEvent {
    pub campaign: Pubkey,
    pub campaign_id: [u8; 32],
    pub name: String,
    pub default_reward_amount: u64,
    pub max_total_rewards: u64,
    pub is_active: bool,
}

#[event]
pub struct CampaignStatusUpdatedEvent {
    pub campaign: Pubkey,
    pub is_active: bool,
    pub max_total_rewards: u64,
    pub default_reward_amount: u64,
}

#[event]
pub struct RewardClaimedEvent {
    pub campaign: Pubkey,
    pub claim_id: [u8; 32],
    pub recipient: Pubkey,
    pub amount: u64,
    pub total_claims: u64,
    pub total_tokens_distributed: u64,
    pub timestamp: i64,
}

#[event]
pub struct TokensBurnedEvent {
    pub authority: Pubkey,
    pub amount: u64,
    pub total_burned: u64,
    pub timestamp: i64,
}

