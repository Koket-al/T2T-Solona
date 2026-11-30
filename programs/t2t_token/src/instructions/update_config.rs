use anchor_lang::prelude::*;

use crate::constants::CONFIG_SEED;
use crate::error::T2TError;
use crate::state::{ConfigUpdatedEvent, ProgramConfig};

#[derive(Accounts)]
pub struct UpdateConfig<'info> {
    pub admin: Signer<'info>,

    #[account(
        mut,
        seeds = [CONFIG_SEED],
        bump = config.bump,
        constraint = admin.key() == config.admin @ T2TError::UnauthorizedAdmin
    )]
    pub config: Account<'info, ProgramConfig>,
}

/// Updates program configuration fields (admin, reward signer, conversion rate, or pause state).
pub fn handle_update_config(
    ctx: Context<UpdateConfig>,
    new_admin: Option<Pubkey>,
    new_reward_signer: Option<Pubkey>,
    new_points_per_token: Option<u64>,
    paused: Option<bool>,
) -> Result<()> {
    let config = &mut ctx.accounts.config;

    if let Some(admin_pubkey) = new_admin {
        require!(admin_pubkey != Pubkey::default(), T2TError::InvalidAuthority);
        config.admin = admin_pubkey;
    }

    if let Some(signer_pubkey) = new_reward_signer {
        require!(signer_pubkey != Pubkey::default(), T2TError::InvalidAuthority);
        config.reward_signer = signer_pubkey;
    }

    if let Some(rate) = new_points_per_token {
        require!(rate > 0, T2TError::InvalidPointsRate);
        config.points_per_token = rate;
    }

    if let Some(is_paused) = paused {
        config.paused = is_paused;
    }

    emit!(ConfigUpdatedEvent {
        admin: config.admin,
        reward_signer: config.reward_signer,
        points_per_token: config.points_per_token,
        paused: config.paused,
    });

    Ok(())
}

