use anchor_lang::prelude::*;

use crate::constants::{CAMPAIGN_SEED, CONFIG_SEED};
use crate::error::T2TError;
use crate::state::{Campaign, CampaignStatusUpdatedEvent, ProgramConfig};

#[derive(Accounts)]
pub struct SetCampaignStatus<'info> {
    pub authority: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        constraint = authority.key() == config.admin || authority.key() == config.reward_signer @ T2TError::UnauthorizedAdmin
    )]
    pub config: Account<'info, ProgramConfig>,

    #[account(
        mut,
        seeds = [CAMPAIGN_SEED, campaign.campaign_id.as_ref()],
        bump = campaign.bump
    )]
    pub campaign: Account<'info, Campaign>,
}

pub fn handle_set_campaign_status(
    ctx: Context<SetCampaignStatus>,
    is_active: bool,
    new_max_total_rewards: Option<u64>,
    new_default_reward_amount: Option<u64>,
) -> Result<()> {
    let campaign = &mut ctx.accounts.campaign;
    campaign.is_active = is_active;

    if let Some(max_rewards) = new_max_total_rewards {
        campaign.max_total_rewards = max_rewards;
    }

    if let Some(default_amount) = new_default_reward_amount {
        require!(default_amount > 0, T2TError::InvalidAmount);
        campaign.default_reward_amount = default_amount;
    }

    emit!(CampaignStatusUpdatedEvent {
        campaign: campaign.key(),
        is_active: campaign.is_active,
        max_total_rewards: campaign.max_total_rewards,
        default_reward_amount: campaign.default_reward_amount,
    });

    Ok(())
}

