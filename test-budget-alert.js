// test-budget-alert.js
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();

async function testBudgetAlert() {
  const budgets = await db.budget.findMany({
    include: {
      user: {
        include: {
          accounts: {
            where: {
              isDefault: true,
            },
          },
        },
      },
    },
  });

  console.log(`Found ${budgets.length} budgets.`);

  for (const budget of budgets) {
    const defaultAccount = budget.user.accounts[0];
    if (!defaultAccount) {
      console.log(`User ${budget.user.email} has no default account. Skipping.`);
      continue;
    }

    const startDate = new Date();
    startDate.setDate(1); // Start of current month

    const expenses = await db.transaction.aggregate({
      where: {
        userId: budget.userId,
        accountId: defaultAccount.id,
        type: "EXPENSE",
        date: {
          gte: startDate,
        },
      },
      _sum: {
        amount: true,
      },
    });

    const totalExpenses = expenses._sum.amount?.toNumber() || 0;
    const budgetAmount = budget.amount?.toNumber() || 0;
    const percentageUsed = (totalExpenses / budgetAmount) * 100;

    console.log(`--- Budget for ${budget.user.email} ---`);
    console.log(`Budget Amount: ${budgetAmount}`);
    console.log(`Total Expenses this month: ${totalExpenses}`);
    console.log(`Percentage Used: ${percentageUsed}%`);
    console.log(`Last Alert Sent: ${budget.lastAlertSent}`);
    
    const shouldSend =
      percentageUsed >= 80 &&
      (!budget.lastAlertSent ||
        isNewMonth(new Date(budget.lastAlertSent), new Date()));
        
    console.log(`Should send alert? ${shouldSend}`);
  }
}

function isNewMonth(lastAlertDate, currentDate) {
  return (
    lastAlertDate.getMonth() !== currentDate.getMonth() ||
    lastAlertDate.getFullYear() !== currentDate.getFullYear()
  );
}

testBudgetAlert()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
