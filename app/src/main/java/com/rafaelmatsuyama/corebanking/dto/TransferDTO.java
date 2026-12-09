package com.rafaelmatsuyama.corebanking.dto;

import java.math.BigDecimal;

public class TransferDTO {

    private Long sourceAccount;
    private Long destinationAccount;
    private BigDecimal amount;

    public TransferDTO() {
    }

    public TransferDTO(Long sourceAccount, Long destinationAccount, BigDecimal amount) {
        this.sourceAccount = sourceAccount;
        this.destinationAccount = destinationAccount;
        this.amount = amount;
    }

    public Long getSourceAccount() {
        return sourceAccount;
    }

    public void setSourceAccount(Long sourceAccount) {
        this.sourceAccount = sourceAccount;
    }

    public Long getDestinationAccount() {
        return destinationAccount;
    }

    public void setDestinationAccount(Long destinationAccount) {
        this.destinationAccount = destinationAccount;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = amount;
    }
}
