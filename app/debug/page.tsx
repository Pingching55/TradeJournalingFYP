"use client";

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/lib/supabase';

export default function DebugPage() {
  const [results, setResults] = useState<any>({});
  const [loading, setLoading] = useState(false);

  const runTests = async () => {
    setLoading(true);
    const testResults: any = {};

    try {
      // Test 1: Check Supabase connection
      testResults.connection = "Testing...";
      const { data: connectionTest, error: connectionError } = await supabase
        .from('profiles')
        .select('count')
        .limit(1);
      
      if (connectionError) {
        testResults.connection = `❌ Connection Error: ${connectionError.message}`;
      } else {
        testResults.connection = "✅ Connected to Supabase";
      }

      // Test 2: Check if profiles table exists
      testResults.profilesTable = "Testing...";
      const { data: profilesData, error: profilesError } = await supabase
        .from('profiles')
        .select('*')
        .limit(5);
      
      if (profilesError) {
        testResults.profilesTable = `❌ Profiles table error: ${profilesError.message}`;
      } else {
        testResults.profilesTable = `✅ Profiles table exists (${profilesData?.length || 0} records)`;
        testResults.profilesData = profilesData;
      }

      // Test 3: Check if trading_accounts table exists
      testResults.tradingAccountsTable = "Testing...";
      const { data: accountsData, error: accountsError } = await supabase
        .from('trading_accounts')
        .select('*')
        .limit(5);
      
      if (accountsError) {
        testResults.tradingAccountsTable = `❌ Trading accounts table error: ${accountsError.message}`;
      } else {
        testResults.tradingAccountsTable = `✅ Trading accounts table exists (${accountsData?.length || 0} records)`;
        testResults.accountsData = accountsData;
      }

      // Test 4: Check current auth user
      testResults.authUser = "Testing...";
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      
      if (userError) {
        testResults.authUser = `❌ Auth error: ${userError.message}`;
      } else if (user) {
        testResults.authUser = `✅ Logged in as: ${user.email}`;
        testResults.userData = {
          id: user.id,
          email: user.email,
          created_at: user.created_at
        };
      } else {
        testResults.authUser = "❌ Not logged in";
      }

      // Test 5: Check environment variables
      testResults.envVars = {
        supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ? "✅ Set" : "❌ Missing",
        supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? "✅ Set" : "❌ Missing"
      };

      // Test 6: Check if tables exist in public schema
      testResults.tablesExist = "Testing...";
      
      // Test trades table specifically
      const tradesTest = await supabase.from('trades').select('count').limit(1);
      const profilesTest = await supabase.from('profiles').select('count').limit(1);
      const accountsTest = await supabase.from('trading_accounts').select('count').limit(1);
      
      testResults.tablesExist = {
        profiles: profilesTest.error ? `❌ ${profilesTest.error.message}` : "✅ Exists",
        trading_accounts: accountsTest.error ? `❌ ${accountsTest.error.message}` : "✅ Exists",
        trades: tradesTest.error ? `❌ ${tradesTest.error.message}` : "✅ Exists"
      };
      
      // Test 7: Test trade creation permissions
      testResults.tradePermissions = "Testing...";
      try {
        console.log('=== TESTING TRADE CREATION ===');
        console.log('User ID:', user ? user.id : 'No user');
        console.log('Available accounts:', accountsData);
        
        if (!user) {
          testResults.tradePermissions = "❌ No user logged in";
        } else if (!accountsData || accountsData.length === 0) {
          testResults.tradePermissions = "❌ No trading accounts found";
        } else {
          const testAccountId = accountsData[0].id;
          console.log('Using account ID:', testAccountId);
          
          const testTradeData = {
            user_id: user.id,
            trading_account_id: testAccountId,
            date: '2025-01-11',
            pair: 'TESTPAIR',
            position: 'Long',
            entry_price: 1200.5,
            exit_price: 1250.75,
            pnl_amount: 150.25,
            notes: 'Test trade from debug page'
          };
          
          console.log('Test trade data:', testTradeData);
          
          const testTradeResult = await supabase
            .from('trades')
            .insert(testTradeData)
            .select();
            
          console.log('Trade creation result:', testTradeResult);
          
          if (testTradeResult.error) {
            console.error('Trade creation error:', testTradeResult.error);
            testResults.tradePermissions = `❌ ${testTradeResult.error.message || 'Unknown error'}`;
            testResults.tradeError = {
              message: testTradeResult.error.message,
              details: testTradeResult.error.details,
              hint: testTradeResult.error.hint,
              code: testTradeResult.error.code
            };
          } else if (testTradeResult.data && testTradeResult.data.length > 0) {
            testResults.tradePermissions = "✅ Can insert trades successfully";
            // Clean up test trade
            await supabase.from('trades').delete().eq('pair', 'TESTPAIR');
            console.log('Test trade cleaned up');
          } else {
            testResults.tradePermissions = "❌ No data returned from trade creation";
          }
        }
      } catch (err) {
        console.error('Trade permission test error:', err);
        testResults.tradePermissions = `❌ JavaScript error: ${err}`;
      }
      
      // Test 8: Check if we can query trades table directly
      testResults.tradesTableQuery = "Testing...";
      try {
        const { data: tradesData, error: tradesQueryError } = await supabase
          .from('trades')
          .select('*')
          .limit(1);
          
        if (tradesQueryError) {
          testResults.tradesTableQuery = `❌ ${tradesQueryError.message}`;
        } else {
          testResults.tradesTableQuery = `✅ Can query trades table (${tradesData?.length || 0} records)`;
        }
      } catch (err) {
        testResults.tradesTableQuery = `❌ Query error: ${err}`;
      }

    } catch (error) {
      testResults.generalError = `❌ General error: ${error}`;
    }

    setResults(testResults);
    setLoading(false);
  };

  useEffect(() => {
    runTests();
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Database Debug</h1>
          <p className="text-gray-600">Checking Supabase connection and database tables</p>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Connection Tests</CardTitle>
            </CardHeader>
            <CardContent>
              <Button onClick={runTests} disabled={loading} className="mb-4">
                {loading ? 'Running Tests...' : 'Run Tests Again'}
              </Button>
              
              <div className="space-y-4">
                <div>
                  <h3 className="font-semibold">Environment Variables:</h3>
                  <pre className="bg-gray-100 p-2 rounded text-sm">
                    {JSON.stringify(results.envVars, null, 2)}
                  </pre>
                </div>

                <div>
                  <h3 className="font-semibold">Connection Status:</h3>
                  <p>{results.connection}</p>
                </div>

                <div>
                  <h3 className="font-semibold">Auth User:</h3>
                  <p>{results.authUser}</p>
                  {results.userData && (
                    <pre className="bg-gray-100 p-2 rounded text-sm mt-2">
                      {JSON.stringify(results.userData, null, 2)}
                    </pre>
                  )}
                </div>

                <div>
                  <h3 className="font-semibold">Profiles Table:</h3>
                  <p>{results.profilesTable}</p>
                  {results.profilesData && (
                    <pre className="bg-gray-100 p-2 rounded text-sm mt-2">
                      {JSON.stringify(results.profilesData, null, 2)}
                    </pre>
                  )}
                </div>

                <div>
                  <h3 className="font-semibold">Trading Accounts Table:</h3>
                  <p>{results.tradingAccountsTable}</p>
                  {results.accountsData && (
                    <pre className="bg-gray-100 p-2 rounded text-sm mt-2">
                      {JSON.stringify(results.accountsData, null, 2)}
                    </pre>
                  )}
                </div>

                <div>
                  <h3 className="font-semibold">Tables Existence Check:</h3>
                  <pre className="bg-gray-100 p-2 rounded text-sm">
                    {JSON.stringify(results.tablesExist, null, 2)}
                  </pre>
                </div>

                {results.generalError && (
                  <div>
                    <h3 className="font-semibold text-red-600">General Error:</h3>
                    <p className="text-red-600">{results.generalError}</p>
                  </div>
                )}
              </div>
                <div>
                  <h3 className="font-semibold">Trade Permissions Test:</h3>
                  <p>{results.tradePermissions}</p>
                </div>

            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}