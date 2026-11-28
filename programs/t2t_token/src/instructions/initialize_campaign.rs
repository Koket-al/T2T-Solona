use anchor_lang::prelude::*;

use crate::constants::{CAMPAIGN_SEED, CONFIG_SEED, MAX_CAMPAIGN_NAME_LEN};
use crate::error::T2TError;
use crate::state::{Campaign, CampaignInitializedEvent, ProgramConfig};

#[derive(Accounts)]
#[instruction(campaign_id: [u8; 32])]
pub struct InitializeCampaign<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        constraint = authority.key() == config.admin || authority.key() == config.reward_signer @ T2TError::UnauthorizedAdmin
    )]
    pub config: Account<'info, ProgramConfig>,

    #[account(
        init,
        payer = authority,
        space = 8 + Campaign::INIT_SPACE,
        seeds = [CAMPAIGN_SEED, campaign_id.as_ref()],
        bump
    )]
    pub campaign: Account<'info, Campaign>,

    pub system_program: Program<'info, System>,
}

pub fn handle_initialize_campaign(
    ctx: Context<InitializeCampaign>,
    campaign_id: [u8; 32],
    name: String,
    default_reward_amount: u64,
    max_total_rewards: u64,
) -> Result<()> {
    require!(campaign_id != [0u8; 32], T2TError::InvalidCampaignId);
    let trimmed = name.trim();
    require!(
        !trimmed.is_empty() && trimmed.len() <= MAX_CAMPAIGN_NAME_LEN,
        T2TError::InvalidCampaignName
    );
    require!(default_reward_amount > 0, T2TError::InvalidAmount);

    let clock = Clock::get()?;
    let campaign = &mut ctx.accounts.campaign;
    campaign.campaign_id = campaign_id;
    campaign.authority = ctx.accounts.authority.key();
    campaign.name = trimmed.to_string();
    campaign.default_reward_amount = default_reward_amount;
    campaign.max_total_rewards = max_total_rewards;
    campaign.total_claims = 0;
    campaign.total_tokens_distributed = 0;
    campaign.is_active = true;
    campaign.created_at = clock.unix_timestamp;
    campaign.bump = ctx.bumps.campaign;

    emit!(CampaignInitializedEvent {
        campaign: campaign.key(),
        campaign_id: campaign.campaign_id,
        name: campaign.name.clone(),
        default_reward_amount: campaign.default_reward_amount,
        max_total_rewards: campaign.max_total_rewards,
        is_active: campaign.is_active,
    });

    Ok(())
}

