use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Mint, MintTo, Token, TokenAccount};

use crate::constants::{CAMPAIGN_SEED, CLAIM_RECEIPT_SEED, CONFIG_SEED, MINT_AUTHORITY_SEED, MINT_SEED};
use crate::error::T2TError;
use crate::state::{Campaign, ClaimReceipt, ProgramConfig, RewardClaimedEvent};

#[derive(Accounts)]
#[instruction(claim_id: [u8; 32])]
pub struct ClaimReward<'info> {
    #[account(mut)]
    pub reward_signer: Signer<'info>,

    #[account(
        mut,
        seeds = [CONFIG_SEED],
        bump = config.bump,
        constraint = !config.paused @ T2TError::ProgramPaused,
        constraint = reward_signer.key() == config.reward_signer || reward_signer.key() == config.admin @ T2TError::UnauthorizedSigner
    )]
    pub config: Account<'info, ProgramConfig>,

    #[account(
        mut,
        seeds = [CAMPAIGN_SEED, campaign.campaign_id.as_ref()],
        bump = campaign.bump,
        constraint = campaign.is_active @ T2TError::CampaignInactive
    )]
    pub campaign: Account<'info, Campaign>,

    #[account(
        mut,
        address = config.mint @ T2TError::InvalidMint,
        seeds = [MINT_SEED],
        bump = config.mint_bump
    )]
    pub mint: Account<'info, Mint>,

    /// CHECK: Program-controlled PDA acting as SPL Token mint authority.
    #[account(
        seeds = [MINT_AUTHORITY_SEED],
        bump = config.mint_authority_bump
    )]
    pub mint_authority: UncheckedAccount<'info>,

    /// CHECK: Recipient wallet address (validated non-default in handler).
    pub recipient: UncheckedAccount<'info>,

    #[account(
        init_if_needed,
        payer = reward_signer,
        associated_token::mint = mint,
        associated_token::authority = recipient
    )]
    pub recipient_token_account: Account<'info, TokenAccount>,

    #[account(
        init,
        payer = reward_signer,
        space = 8 + ClaimReceipt::INIT_SPACE,
        seeds = [CLAIM_RECEIPT_SEED, campaign.key().as_ref(), claim_id.as_ref()],
        bump
    )]
    pub claim_receipt: Account<'info, ClaimReceipt>,

    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn handle_claim_reward(
    ctx: Context<ClaimReward>,
    claim_id: [u8; 32],
    amount: u64,
) -> Result<()> {
    require!(claim_id != [0u8; 32], T2TError::InvalidClaimId);
    require!(amount > 0, T2TError::InvalidAmount);
    require!(
        ctx.accounts.recipient.key() != Pubkey::default(),
        T2TError::InvalidRecipient
    );

    let campaign = &mut ctx.accounts.campaign;
    let new_campaign_distributed = campaign
        .total_tokens_distributed
        .checked_add(amount)
        .ok_or(T2TError::MathOverflow)?;

    if campaign.max_total_rewards > 0 {
        require!(
            new_campaign_distributed <= campaign.max_total_rewards,
            T2TError::CampaignCapExceeded
        );
    }

    let new_total_claims = campaign
        .total_claims
        .checked_add(1)
        .ok_or(T2TError::MathOverflow)?;

    let config = &mut ctx.accounts.config;
    let new_total_minted = config
        .total_minted
        .checked_add(amount)
        .ok_or(T2TError::MathOverflow)?;

    let authority_bump = config.mint_authority_bump;
    let signer_seeds: &[&[&[u8]]] = &[&[MINT_AUTHORITY_SEED, &[authority_bump]]];

    let cpi_ctx = CpiContext::new_with_signer(
        ctx.accounts.token_program.key(),
        MintTo {
            mint: ctx.accounts.mint.to_account_info(),
            to: ctx.accounts.recipient_token_account.to_account_info(),
            authority: ctx.accounts.mint_authority.to_account_info(),
        },
        signer_seeds,
    );
    token::mint_to(cpi_ctx, amount)?;

    campaign.total_claims = new_total_claims;
    campaign.total_tokens_distributed = new_campaign_distributed;
    config.total_minted = new_total_minted;

    let clock = Clock::get()?;
    let receipt = &mut ctx.accounts.claim_receipt;
    receipt.claim_id = claim_id;
    receipt.campaign = campaign.key();
    receipt.recipient = ctx.accounts.recipient.key();
    receipt.amount = amount;
    receipt.claimed_at = clock.unix_timestamp;
    receipt.bump = ctx.bumps.claim_receipt;

    emit!(RewardClaimedEvent {
        campaign: campaign.key(),
        claim_id,
        recipient: receipt.recipient,
        amount,
        total_claims: campaign.total_claims,
        total_tokens_distributed: campaign.total_tokens_distributed,
        timestamp: clock.unix_timestamp,
    });

    Ok(())
}

