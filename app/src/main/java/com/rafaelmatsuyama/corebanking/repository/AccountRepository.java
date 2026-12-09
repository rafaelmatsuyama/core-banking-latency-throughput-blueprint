package com.rafaelmatsuyama.corebanking.repository;

import com.rafaelmatsuyama.corebanking.entity.Account;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface AccountRepository extends JpaRepository<Account, Long> {
}
